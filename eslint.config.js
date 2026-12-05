import js from "@eslint/js";
import svelte from "eslint-plugin-svelte";
import tseslint from "typescript-eslint";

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
              message:
                "The share page must not import from src/app/; use a module outside src/app/ instead. See docs/dev/LINT_RULES.md#share-page-no-app-imports",
            },
          ],
        },
      ],
    },
  },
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
          message:
            "Setting innerHTML bypasses escaping; use textContent, DOM nodes or a Svelte binding instead. See docs/dev/LINT_RULES.md#no-innerhtml",
        },
        {
          property: "outerHTML",
          message:
            "Setting outerHTML bypasses escaping; use textContent, DOM nodes or a Svelte binding instead. See docs/dev/LINT_RULES.md#no-innerhtml",
        },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.property.name='insertAdjacentHTML']",
          message:
            "insertAdjacentHTML bypasses escaping; use DOM nodes or a Svelte binding instead. See docs/dev/LINT_RULES.md#no-insertadjacenthtml",
        },
        {
          selector: "CallExpression[callee.object.name='document'][callee.property.name='write']",
          message:
            "document.write bypasses escaping; use DOM nodes or a Svelte binding instead. See docs/dev/LINT_RULES.md#no-document-write",
        },
      ],
    },
  },
);
