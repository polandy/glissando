// Fails when a custom ESLint message lacks the fix part or the pointer into docs/dev/LINT_RULES.md.
import { readFileSync } from "node:fs";
import { exit, stderr } from "node:process";
import { pathToFileURL } from "node:url";

const RULES_DOC = "docs/dev/LINT_RULES.md";
const FIX_PART = /\buse\b.+\binstead\b/i;
const DOC_POINTER = /docs\/dev\/LINT_RULES\.md#([\w-]+)/;
const RESTRICTED_RULES = [
  "no-restricted-syntax",
  "no-restricted-properties",
  "no-restricted-imports",
  "no-restricted-globals",
];

function collectMessages(value, rule, found) {
  if (Array.isArray(value)) {
    for (const item of value) collectMessages(item, rule, found);
  } else if (value !== null && typeof value === "object") {
    for (const [key, inner] of Object.entries(value)) {
      if (key === "message" && typeof inner === "string") found.push({ rule, message: inner });
      else collectMessages(inner, rule, found);
    }
  }
}

const { default: config } = await import(pathToFileURL("eslint.config.js").href);
const found = [];
for (const entry of config) {
  for (const rule of RESTRICTED_RULES) collectMessages(entry.rules?.[rule], rule, found);
}

const anchors = new Set(
  [...readFileSync(RULES_DOC, "utf8").matchAll(/^#+ (.+)$/gm)].map((m) =>
    m[1]
      .toLowerCase()
      .replace(/[^\w\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-"),
  ),
);

const problems = [];
if (found.length === 0) problems.push("no custom messages found in eslint.config.js");
for (const { rule, message } of found) {
  if (!FIX_PART.test(message)) problems.push(`${rule}: no "use … instead" part: ${message}`);
  const anchor = DOC_POINTER.exec(message)?.[1];
  if (anchor === undefined) problems.push(`${rule}: no ${RULES_DOC}#anchor pointer: ${message}`);
  else if (!anchors.has(anchor)) problems.push(`${rule}: no "${anchor}" section in ${RULES_DOC}`);
}
if (problems.length > 0) {
  stderr.write(`${problems.join("\n")}\n`);
  exit(1);
}
