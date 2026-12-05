import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const ESLINT_CONFIG = "../eslint.config.js";
const RULES_DOC = "docs/dev/LINT_RULES.md";
const FIX_PART = /\buse\b.+\binstead\b/i;
const DOC_POINTER = /docs\/dev\/[\w-]+\.md#([\w-]+)/;

interface CustomMessage {
  rule: string;
  message: string;
}

const { default: config } = (await import(ESLINT_CONFIG)) as {
  default: { rules?: Record<string, unknown> }[];
};

const restrictedRules = [
  "no-restricted-syntax",
  "no-restricted-properties",
  "no-restricted-imports",
  "no-restricted-globals",
];

function collectMessages(value: unknown, rule: string, found: CustomMessage[]): void {
  if (Array.isArray(value)) {
    for (const item of value) collectMessages(item, rule, found);
  } else if (value !== null && typeof value === "object") {
    for (const [key, inner] of Object.entries(value)) {
      if (key === "message" && typeof inner === "string") found.push({ rule, message: inner });
      else collectMessages(inner, rule, found);
    }
  }
}

function customMessages(): CustomMessage[] {
  const found: CustomMessage[] = [];
  for (const entry of config) {
    for (const rule of restrictedRules) collectMessages(entry.rules?.[rule], rule, found);
  }
  return found;
}

const anchors = new Set(
  [...readFileSync(RULES_DOC, "utf8").matchAll(/^#+ (.+)$/gm)].map((m) =>
    (m[1] ?? "")
      .toLowerCase()
      .replace(/[^\w\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-"),
  ),
);

describe("custom lint messages", () => {
  const messages = customMessages();

  it("finds the custom messages of the config", () => {
    expect(messages.length).toBeGreaterThan(0);
  });

  it.each(messages)("$rule: $message states the fix", ({ message }) => {
    expect(message).toMatch(FIX_PART);
  });

  it.each(messages)("$rule: $message points at a documented rule", ({ message }) => {
    const anchor = DOC_POINTER.exec(message)?.[1];
    expect(anchor, `no docs/dev/<file>.md#anchor in the message`).toBeDefined();
    expect(message).toContain(RULES_DOC);
    expect(anchors.has(anchor ?? "")).toBe(true);
  });
});
