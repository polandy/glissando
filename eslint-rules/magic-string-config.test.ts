import { ESLint } from "eslint";
import tseslint from "typescript-eslint";
import { describe, expect, it } from "vitest";
import { createMagicStringConfig } from "./magic-string-rule.ts";

const RULE = "glissando-strings/no-magic-string";
const ERROR = 2;
const SHARED = "shared-value";

const eslint = new ESLint({
  overrideConfigFile: true,
  overrideConfig: [
    { files: ["**/*.ts"], languageOptions: { parser: tseslint.parser } },
    ...createMagicStringConfig({ otherFileCount: (literal) => (literal === SHARED ? 1 : 0) }),
  ],
});

async function lint(code: string, filePath: string) {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? []).filter((m) => m.ruleId === RULE);
}

describe("no-magic-string config", () => {
  it.each([
    ["a comparison", `if (mode === "edit") {}`, "no-magic-string"],
    ["a literal shared across files", `f("${SHARED}");`, "no-magic-string"],
  ])("reports %s and states the fix", async (_name, code, anchor) => {
    const [hit] = await lint(code, "src/a.ts");
    expect(hit?.message).toMatch(
      new RegExp(
        `; use a named exported constant .+ instead\\. See docs/dev/LINT_RULES\\.md#${anchor}$`,
      ),
    );
  });

  it("reports a finding as an error, never a warning", async () => {
    const [hit] = await lint(`if (mode === "edit") {}`, "src/a.ts");
    expect(hit?.severity).toBe(ERROR);
  });

  it("checks server code too", async () => {
    expect(await lint(`if (mode === "edit") {}`, "server/a.ts")).toHaveLength(1);
  });

  it.each([
    ["a test", "src/a.test.ts"],
    ["a testing helper", "src/app/testing/fake.ts"],
    ["an i18n catalogue", "src/app/i18n/catalogue-en.ts"],
    ["a script", "scripts/a.ts"],
  ])("leaves %s alone", async (_name, filePath) => {
    expect(await lint(`if (mode === "edit") { f("${SHARED}"); }`, filePath)).toEqual([]);
  });
});
