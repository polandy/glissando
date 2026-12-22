import type { Rule } from "eslint";
import { classifyLiteral, isTestModule, type Node } from "./magic-string-literals.ts";

// ESLint rule against magic strings; the why is in docs/dev/LINT_RULES.md.
const LINT_RULES_DOC = "docs/dev/LINT_RULES.md";
const ANCHOR = "no-magic-string";
const FIX =
  "a named exported constant (SCREAMING_SNAKE_CASE, next to the concept in the module that owns it, never a constants grab-bag)";

/** Where else a string literal occurs, so one file's lint can see the others. */
export type LiteralIndex = {
  otherFileCount(literal: string, filename: string): number;
};

function message(problem: string): string {
  return `${problem}; use ${FIX} instead. See ${LINT_RULES_DOC}#${ANCHOR}`;
}

export function createNoMagicString(index: LiteralIndex) {
  return {
    meta: {
      type: "suggestion" as const,
      schema: [],
      messages: {
        compared: message('The string literal "{{literal}}" is compared or switched on'),
        sharedElsewhere: message(
          'The string literal "{{literal}}" also occurs in {{count}} other file(s)',
        ),
      },
    },
    create(context: Rule.RuleContext) {
      if (isTestModule(context.sourceCode.ast)) return {};
      return {
        Literal(node: Node) {
          const use = classifyLiteral(node);
          if (use === undefined || typeof node.value !== "string") return;
          const literal = node.value;
          if (use === "compared") {
            context.report({ node, messageId: "compared", data: { literal } });
            return;
          }
          const count = index.otherFileCount(literal, context.filename);
          if (count > 0) {
            context.report({
              node,
              messageId: "sharedElsewhere",
              data: { literal, count: String(count) },
            });
          }
        },
      };
    },
  };
}

/** Production code only: tests state expectations literally on purpose, catalogues are data. */
export const MAGIC_STRING_FILES = ["src/**/*.ts", "src/**/*.svelte", "server/**/*.ts"];
export const MAGIC_STRING_IGNORES = ["**/*.test.ts", "**/testing/**", "**/i18n/catalogue-*.ts"];

export function createMagicStringConfig(index: LiteralIndex) {
  return [
    {
      files: MAGIC_STRING_FILES,
      ignores: MAGIC_STRING_IGNORES,
      plugins: {
        "glissando-strings": { rules: { "no-magic-string": createNoMagicString(index) } },
      },
      rules: { "glissando-strings/no-magic-string": "error" },
    },
  ] as const;
}
