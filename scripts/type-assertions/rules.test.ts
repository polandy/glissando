import { ESLint } from "eslint";
import tseslint from "typescript-eslint";
import { describe, expect, it } from "vitest";
import { typeAssertionConfig } from "./rules.ts";

const DOUBLE_CAST_RULE = "glissando/no-double-cast";
const CAST_REASON_RULE = "glissando/cast-needs-reason";

const eslint = new ESLint({
  overrideConfigFile: true,
  overrideConfig: [
    { files: ["**/*.ts"], languageOptions: { parser: tseslint.parser } },
    ...typeAssertionConfig,
  ],
});

async function lint(code: string, filePath = "src/sample.ts") {
  const [result] = await eslint.lintText(code, { filePath });
  return result?.messages ?? [];
}

describe("type assertion guard", () => {
  it.each([
    ["as unknown as", "const y = x as unknown as Y;"],
    ["as any as", "const y = x as any as Y;"],
    ["a longer chain", "const y = x as A as B as C;"],
  ])("reports %s as an error that states the fix", async (_name, code) => {
    const messages = await lint(code);
    const hit = messages.find((m) => m.ruleId === DOUBLE_CAST_RULE);
    expect(hit?.severity).toBe(2);
    expect(hit?.message).toMatch(
      /; use .+ instead\. See docs\/dev\/LINT_RULES\.md#no-double-cast$/,
    );
  });

  it("reports a double cast in a test file too", async () => {
    const messages = await lint("const y = x as unknown as Y;", "src/a.test.ts");
    expect(messages.map((m) => m.ruleId)).toContain(DOUBLE_CAST_RULE);
  });

  it("reports a plain cast without a reason", async () => {
    const messages = await lint("const y = x as Y;");
    const hit = messages.find((m) => m.ruleId === CAST_REASON_RULE);
    expect(hit?.severity).toBe(2);
    expect(hit?.message).toMatch(
      /; use .+ instead\. See docs\/dev\/LINT_RULES\.md#cast-needs-reason$/,
    );
  });

  it("accepts a plain cast with a same-line cast reason", async () => {
    expect(await lint("const y = x as Y; // cast: the map holds only Y")).toEqual([]);
  });

  it("accepts the reason on the line where a multi-line cast ends", async () => {
    expect(await lint("const y = foo(\n  a,\n) as Y; // cast: foo is generic")).toEqual([]);
  });

  it("rejects a cast comment without a reason", async () => {
    const messages = await lint("const y = x as Y; // cast:");
    expect(messages.map((m) => m.ruleId)).toContain(CAST_REASON_RULE);
  });

  it("rejects a reason on the line above", async () => {
    const messages = await lint("// cast: the map holds only Y\nconst y = x as Y;");
    expect(messages.map((m) => m.ruleId)).toContain(CAST_REASON_RULE);
  });

  it("allows as const", async () => {
    expect(await lint("const y = [1, 2] as const;")).toEqual([]);
  });

  it("does not warn about plain casts in tests or testing helpers", async () => {
    expect(await lint("const y = x as Y;", "src/a.test.ts")).toEqual([]);
    expect(await lint("const y = x as Y;", "src/app/testing/fake.ts")).toEqual([]);
  });

  it("reports a double cast once, not also as a plain cast", async () => {
    const messages = await lint("const y = x as unknown as Y;");
    expect(messages.map((m) => m.ruleId)).toEqual([DOUBLE_CAST_RULE]);
  });

  it("reports nothing for an annotation or import alias", async () => {
    expect(await lint('import { a as b } from "m";\nconst y: Y = b;')).toEqual([]);
  });
});
