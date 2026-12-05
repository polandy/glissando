import js from "@eslint/js";
import svelte from "eslint-plugin-svelte";
import tseslint from "typescript-eslint";
import { typeAssertionConfig } from "./scripts/type-assertions/rules.ts";
import { unknownSignatureConfig } from "./eslint-rules/unknown-signature-rule.ts";
import { lazyRepoIndex } from "./eslint-rules/magic-string-index.ts";
import {
  createMagicStringConfig,
  MAGIC_STRING_FILES,
  MAGIC_STRING_IGNORES,
} from "./eslint-rules/magic-string-rule.ts";

const LINT_RULES_DOC = "docs/dev/LINT_RULES.md";

// Every custom message names the problem, the fix and the rule's doc entry; a part left empty fails here.
export function lintMessage(problem, fix, anchor) {
  if (!problem.trim() || !fix.trim() || !anchor.trim()) {
    throw new Error(`Lint message needs problem, fix and anchor: ${problem}`);
  }
  return `${problem}; use ${fix} instead. See ${LINT_RULES_DOC}#${anchor}`;
}

export default tseslint.config(
  {
    // src/import/libav/ is the built music decoder (ADR-0020).
    ignores: [
      "dist/",
      "dist-server/",
      "coverage/",
      "dist-next/",
      "playwright-report/",
      "test-results/",
      "src/import/libav/*.mjs",
      "src/import/libav/*.wasm",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  ...svelte.configs.recommended,
  {
    // Type information lets these rules see a dropped promise; the strict preset runs without it.
    files: ["**/*.ts", "**/*.svelte"],
    languageOptions: {
      parserOptions: { projectService: true, extraFileExtensions: [".svelte"] },
    },
    rules: {
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": "error",
    },
  },
  {
    // In the app a dropped promise is handled, never silenced with `void`: it would end as a generic toast.
    files: ["src/app/**/*.ts", "src/app/**/*.svelte"],
    ignores: ["**/*.test.ts", "**/testing/**"],
    rules: { "@typescript-eslint/no-floating-promises": ["error", { ignoreVoid: false }] },
  },
  {
    files: ["**/*.svelte", "**/*.svelte.ts"],
    languageOptions: { parserOptions: { parser: tseslint.parser } },
    // TypeScript resolves globals (svelte-check); no-undef only knows a fixed list.
    rules: { "no-undef": "off" },
  },
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
    },
  },
  {
    // share.html is built without the app (RECIPIENTS_PAGE.md); its code must not pull app modules in.
    files: ["src/share-page/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["**/app/**"],
              message: lintMessage(
                "The share page must not import from src/app/",
                "a module outside src/app/",
                "share-page-no-app-imports",
              ),
            },
          ],
        },
      ],
    },
  },
  ...typeAssertionConfig,
  ...unknownSignatureConfig,
  ...createMagicStringConfig(
    lazyRepoIndex(import.meta.dirname, MAGIC_STRING_FILES, MAGIC_STRING_IGNORES),
  ),
  {
    files: [".dependency-cruiser.cjs"],
    languageOptions: { globals: { module: "writable" } },
  },
  {
    // page.evaluate callbacks run in the browser, so both sides' globals are named here.
    files: ["scripts/ux-tour/*.mjs"],
    languageOptions: {
      globals: {
        process: "readonly",
        Buffer: "readonly",
        console: "readonly",
        URL: "readonly",
        document: "readonly",
        Element: "readonly",
        Event: "readonly",
        StorageManager: "readonly",
        getComputedStyle: "readonly",
        innerHeight: "readonly",
      },
    },
  },
  {
    // A .glissando file's own README.txt or index.html (ADR-0038) must never reach the DOM.
    rules: {
      "no-restricted-properties": [
        "error",
        {
          property: "innerHTML",
          message: lintMessage(
            "Setting innerHTML bypasses escaping",
            "textContent, DOM nodes or a Svelte binding",
            "no-innerhtml",
          ),
        },
        {
          property: "outerHTML",
          message: lintMessage(
            "Setting outerHTML bypasses escaping",
            "textContent, DOM nodes or a Svelte binding",
            "no-innerhtml",
          ),
        },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.property.name='insertAdjacentHTML']",
          message: lintMessage(
            "insertAdjacentHTML bypasses escaping",
            "DOM nodes or a Svelte binding",
            "no-insertadjacenthtml",
          ),
        },
        {
          selector: "CallExpression[callee.object.name='document'][callee.property.name='write']",
          message: lintMessage(
            "document.write bypasses escaping",
            "DOM nodes or a Svelte binding",
            "no-document-write",
          ),
        },
      ],
    },
  },
);
