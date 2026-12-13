import { ESLint } from "eslint";
import tseslint from "typescript-eslint";
import { describe, expect, it } from "vitest";
import { UNKNOWN_SIGNATURE_RULE_ID, unknownSignatureConfig } from "./unknown-signature-rule.ts";

const eslint = new ESLint({
  overrideConfigFile: true,
  overrideConfig: [
    { files: ["**/*.ts"], languageOptions: { parser: tseslint.parser } },
    ...unknownSignatureConfig,
  ],
});

async function hits(code: string, filePath = "src/sample.ts") {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? []).filter((m) => m.ruleId === UNKNOWN_SIGNATURE_RULE_ID);
}

describe("no-unknown-in-exported-signature", () => {
  it("warns on an exported (x: unknown) => unknown and states the fix", async () => {
    const [hit] = await hits("export const f = (x: unknown): unknown => x;");
    expect(hit?.severity).toBe(1);
    expect(hit?.message).toMatch(
      /; use .+ instead\. See docs\/dev\/LINT_RULES\.md#no-unknown-in-exported-signature$/,
    );
  });

  it.each([
    ["function declaration param", "export function f(x: unknown): void {}"],
    ["return type only", "export function f(): unknown { return 1; }"],
    ["nested in a generic", "export function f(): Promise<unknown> { return Promise.resolve(1); }"],
    ["default export", "export default function (x: unknown): void {}"],
  ])("warns on %s", async (_name, code) => {
    expect(await hits(code)).toHaveLength(1);
  });

  it.each([
    ["type guard", "export function isUser(x: unknown): x is User { return true; }"],
    ["assertion function", "export function assertUser(x: unknown): asserts x is User {}"],
    ["parse entry point", "export function parseUser(raw: unknown): User { return raw as User; }"],
    ["reader helper", "export const readString = (raw: unknown): string => String(raw);"],
    ["concrete types", "export function f(x: string): number { return 1; }"],
    ["not exported", "function f(x: unknown): unknown { return x; }"],
  ])("accepts %s", async (_name, code) => {
    expect(await hits(code)).toEqual([]);
  });

  it("still warns when a parse entry point returns unknown", async () => {
    expect(
      await hits("export function parseUser(raw: unknown): unknown { return raw; }"),
    ).toHaveLength(1);
  });

  it("ignores test files", async () => {
    expect(await hits("export const f = (x: unknown): unknown => x;", "src/a.test.ts")).toEqual([]);
  });
});
