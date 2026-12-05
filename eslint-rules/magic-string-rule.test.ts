import { RuleTester } from "eslint";
import svelte from "eslint-plugin-svelte";
import tseslint from "typescript-eslint";
import { describe, it } from "vitest";
import { createNoMagicString, type LiteralIndex } from "./magic-string-rule.ts";

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const SHARED = "shared-value";
const SHARED_SHORT = "ab";
const COMPARED = "compared";
const SHARED_ELSEWHERE = "sharedElsewhere";

const ONLY_HERE = "only-here";

// A fake repo in which every literal but ONLY_HERE also occurs in one other file.
const index: LiteralIndex = { otherFileCount: (literal) => (literal === ONLY_HERE ? 0 : 1) };
const rule = createNoMagicString(index);

const tester = new RuleTester({ languageOptions: { parser: tseslint.parser } });
const svelteParser = svelte.configs.base.find((entry) => entry.processor)?.languageOptions?.parser;
const svelteTester = new RuleTester({
  languageOptions: { parser: svelteParser, parserOptions: { parser: tseslint.parser } },
});

const compared = { messageId: COMPARED };
const sharedElsewhere = { messageId: SHARED_ELSEWHERE };

tester.run("no-magic-string", rule, {
  valid: [
    // i18n and translation calls
    `t("${SHARED}");`,
    `i18n.t("${SHARED}");`,
    // import paths
    `import x from "${SHARED}";`,
    `import type { X } from "${SHARED}";`,
    `export * from "${SHARED}";`,
    `export { x } from "${SHARED}";`,
    `const m = import("${SHARED}");`,
    // object keys
    `const o = { "${SHARED}": 1 };`,
    `const v = o["${SHARED}"];`,
    `class C { "${SHARED}" = 1; }`,
    `interface I { "${SHARED}": number }`,
    // `as const` constant definitions themselves
    `const KINDS = ["${SHARED}", "other"] as const;`,
    `const KIND = { edit: "${SHARED}" } as const satisfies Record<string, string>;`,
    // literals already exported as a constant
    `export const KIND = "${SHARED}";`,
    `export const KINDS = ["${SHARED}"];`,
    // type positions, typeof checks, empty strings, short literals, directives
    `type Kind = "${SHARED}" | "other";`,
    `const k = x as "${SHARED}";`,
    `if (typeof x === "string") {}`,
    `if ("${SHARED}" !== typeof x) {}`,
    `switch (typeof x) { case "number": break; }`,
    `if (x === "") {}`,
    `const s = "${SHARED_SHORT}";`,
    `"use strict";`,
    // the platform's own vocabulary: tag and event names
    `document.createElement("${SHARED}");`,
    `el.addEventListener("${SHARED}", f);`,
    `el.removeEventListener("${SHARED}", f);`,
    // a module that imports the test runner is test code
    `import { it } from "vitest"; if (x === "${SHARED}") {}`,
    // a literal that occurs in this file only
    `const s = "${ONLY_HERE}";`,
  ],
  invalid: [
    { code: `if (mode === "edit") {}`, errors: [compared] },
    { code: `if (mode === "${ONLY_HERE}") {}`, errors: [compared] },
    { code: `if (mode !== "edit") {}`, errors: [compared] },
    { code: `if ("edit" == mode) {}`, errors: [compared] },
    { code: `switch (mode) { case "edit": break; }`, errors: [compared] },
    { code: `if (mode === "${SHARED}") {}`, errors: [compared] },
    { code: `const s = "${SHARED}";`, errors: [sharedElsewhere] },
    { code: `f("${SHARED}");`, errors: [sharedElsewhere] },
    { code: `const KIND = "${SHARED}";`, errors: [sharedElsewhere] },
    { code: `export const kind = make("${SHARED}");`, errors: [sharedElsewhere] },
    { code: `const KINDS = ["${SHARED}"];`, errors: [sharedElsewhere] },
    { code: `o[f("${SHARED}")] = 1;`, errors: [sharedElsewhere] },
  ],
});

svelteTester.run("no-magic-string in Svelte", rule, {
  valid: [
    { code: `<div class={on ? "${SHARED}" : "other"}></div>`, filename: "a.svelte" },
    { code: `<div class={["${SHARED}", on && "x"]}></div>`, filename: "a.svelte" },
    { code: `<div class:active={on} class="${SHARED}"></div>`, filename: "a.svelte" },
    { code: `<p>{t("${SHARED}")}</p>`, filename: "a.svelte" },
  ],
  invalid: [
    { code: `{#if mode === "edit"}<p></p>{/if}`, filename: "a.svelte", errors: [compared] },
    {
      code: `<script lang="ts">const s = "${SHARED}";</script>`,
      filename: "a.svelte",
      errors: [sharedElsewhere],
    },
    { code: `<div title={"${SHARED}"}></div>`, filename: "a.svelte", errors: [sharedElsewhere] },
  ],
});
