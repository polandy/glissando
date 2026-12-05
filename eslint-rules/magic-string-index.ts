import { globSync, readFileSync } from "node:fs";
import { join, parse, resolve } from "node:path";
import { Linter, type Rule } from "eslint";
import svelte from "eslint-plugin-svelte";
import tseslint from "typescript-eslint";
import { classifyLiteral, isTestModule, type Node } from "./magic-string-literals.ts";
import type { LiteralIndex } from "./magic-string-rule.ts";

type SourceFile = { path: string; code: string };

const COLLECTOR = "collect/literals";

/** The string literals in one file the rule would weigh against other files. */
function collectLiterals(linter: Linter, configs: Linter.Config[], file: SourceFile): Set<string> {
  const found = new Set<string>();
  const collector = {
    create: (context: Rule.RuleContext) => ({
      Literal(node: Node) {
        if (isTestModule(context.sourceCode.ast)) return;
        if (classifyLiteral(node) === "shareable" && typeof node.value === "string")
          found.add(node.value);
      },
    }),
  };
  const messages = linter.verify(
    file.code,
    [
      ...configs,
      {
        linterOptions: { reportUnusedDisableDirectives: "off" },
        plugins: { collect: { rules: { literals: collector } } },
        rules: { [COLLECTOR]: "error" },
      },
    ],
    file.path,
  );
  const fatal = messages.find((m) => m.fatal);
  if (fatal) throw new Error(`Cannot parse ${file.path} for the literal index: ${fatal.message}`);
  return found;
}

export function buildLiteralIndex(files: readonly SourceFile[]): LiteralIndex {
  const linter = new Linter({ configType: "flat", cwd: parse(resolve(".")).root });
  const configs: Linter.Config[] = [
    { files: ["**/*.ts"], languageOptions: { parser: tseslint.parser } },
    ...svelte.configs.base,
    {
      files: ["**/*.svelte", "**/*.svelte.ts"],
      languageOptions: { parserOptions: { parser: tseslint.parser } },
    },
  ];
  const filesByLiteral = new Map<string, Set<string>>();
  for (const file of files) {
    for (const literal of collectLiterals(linter, configs, file)) {
      const holders = filesByLiteral.get(literal) ?? new Set<string>();
      holders.add(resolve(file.path));
      filesByLiteral.set(literal, holders);
    }
  }
  return {
    otherFileCount(literal, filename) {
      const holders = filesByLiteral.get(literal);
      if (!holders) return 0;
      return holders.size - (holders.has(resolve(filename)) ? 1 : 0);
    },
  };
}

/** The index of the files under `root` matching the rule's globs, built on first use. */
export function lazyRepoIndex(root: string, patterns: string[], ignores: string[]): LiteralIndex {
  let index: LiteralIndex | undefined;
  return {
    otherFileCount(literal, filename) {
      index ??= buildLiteralIndex(
        globSync(patterns, { cwd: root, exclude: ignores }).map((relative) => {
          const absolute = join(root, relative);
          return { path: absolute, code: readFileSync(absolute, "utf8") };
        }),
      );
      return index.otherFileCount(literal, filename);
    },
  };
}
