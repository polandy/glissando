import { describe, expect, it } from "vitest";
// @ts-expect-error: eslint.config.js is untyped JavaScript
import untypedConfig, { lintMessage as untypedLintMessage } from "../eslint.config.js";

const config = untypedConfig as readonly unknown[];
const lintMessage = untypedLintMessage as (problem: string, fix: string, anchor: string) => string;

const FORM = /^.+; use .+ instead\. See docs\/dev\/LINT_RULES\.md#[a-z0-9-]+$/;

function messagesIn(options: unknown): string[] {
  if (Array.isArray(options)) return options.flatMap(messagesIn);
  if (typeof options !== "object" || options === null) return [];
  return Object.entries(options).flatMap(([key, value]) =>
    key === "message" && typeof value === "string" ? [value] : messagesIn(value),
  );
}

// Only each entry's own `rules`: plugin objects elsewhere in the config are cyclic.
function configuredMessages(entries: readonly unknown[]): string[] {
  return entries.flatMap((entry) => messagesIn((entry as { rules?: unknown }).rules));
}

describe("lintMessage", () => {
  it("builds a message with problem, fix and doc anchor", () => {
    expect(lintMessage("Setting innerHTML bypasses escaping", "textContent", "no-innerhtml")).toBe(
      "Setting innerHTML bypasses escaping; use textContent instead. See docs/dev/LINT_RULES.md#no-innerhtml",
    );
  });

  it.each([
    ["problem", ["", "textContent", "no-innerhtml"]],
    ["fix", ["innerHTML is unsafe", "  ", "no-innerhtml"]],
    ["anchor", ["innerHTML is unsafe", "textContent", ""]],
  ] as const)(
    "throws naming the message when the %s is missing",
    (_part, [problem, fix, anchor]) => {
      expect(() => lintMessage(problem, fix, anchor)).toThrow(
        `Lint message needs problem, fix and anchor: ${problem}`,
      );
    },
  );
});

describe("eslint.config.js", () => {
  it("states problem and fix in every configured custom message", () => {
    const messages = configuredMessages(config);
    expect(messages.length).toBeGreaterThan(0);
    for (const message of messages) expect(message).toMatch(FORM);
  });
});
