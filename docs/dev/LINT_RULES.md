# Custom lint rules

Every custom ESLint message (`eslint.config.js`) has the form
`<what is wrong>; use <the right way> instead. See docs/dev/LINT_RULES.md#<anchor>`.
`lintMessage(problem, fix, anchor)` in `eslint.config.js` builds every message and throws when a part is empty. Add the rule's entry here and pass its anchor. A new rule adds its entry here first.

## no-innerhtml

Why: a `.glissando` file's own README.txt or index.html (ADR-0038) must never reach the DOM;
`innerHTML` and `outerHTML` skip escaping.

- Bad: `el.innerHTML = name;`
- Good: `el.textContent = name;`, `document.createElement(...)`, or a Svelte binding.

## no-insertadjacenthtml

Why: `insertAdjacentHTML` parses a string as markup, like `innerHTML`.

- Bad: `el.insertAdjacentHTML("beforeend", html);`
- Good: `el.append(document.createElement("li"))`, or render the markup in a Svelte template.

## no-document-write

Why: `document.write` parses a string as markup and blocks parsing.

- Bad: `document.write(html);`
- Good: DOM nodes (`document.body.append(node)`) or a Svelte template.

## share-page-no-app-imports

Why: `share.html` is built without the app; its code must not pull app modules in.

- Bad: `import { x } from "../app/x";` in `src/share-page/`
- Good: move the shared piece to a module outside `src/app/` and import that.

## no-double-cast

Why: `as unknown as T`, `as any as T` and longer chains tell the compiler to stop checking, so a wrong
type reaches review unseen. Applies everywhere, tests included.

- Bad: `const user = JSON.parse(text) as unknown as User;`
- Good: a type guard or parser that checks the value (`if (!isUser(value)) throw ...`), or a typed fake in tests.

## cast-needs-reason

Why: a plain `as T` hides a wrong type just as well; a stated reason makes the author and the reviewer
look at it. `as const`, tests (`*.test.ts`, `testing/`, `e2e/`) are exempt.

- Bad: `const input = event.target as HTMLInputElement;`
- Good: `event.target instanceof HTMLInputElement`, or `const input = node as HTMLInputElement; // cast: the template only binds inputs`.

## no-magic-string

`glissando-strings/no-magic-string` (`scripts/type-assertions/magic-string-*.ts`), severity **warn** until the
cleanup tasks raise it to error.

Why: CODING_PRINCIPLES §4 — a string literal that is compared or switched on, or that recurs across
files, drifts apart from its twin when one side is renamed; a named constant makes the compiler see both.

It reports a string literal that

- is compared with `===`, `!==`, `==`, `!=` or used as a `case` label (any length but `""`), or
- has 3 or more characters and also occurs in another file it checks.

It checks `src/` and `server/` production code. Not reported, and not counted across files: tests
(`*.test.ts`, `testing/`, any module importing `vitest`), i18n catalogues and `t(...)` calls,
import paths, object and member keys, type positions (`type Kind = "a" | "b"`), `typeof` checks,
Svelte `class` attributes, tag and event names passed to `createElement` and
`add/removeEventListener`, the data of an `as const` constant and of an exported `const`.

The cross-file count comes from an index each lint worker builds once from the files on disk
(`scripts/type-assertions/magic-string-index.ts`); it adds about a third to `npx eslint .`.

- Bad: `if (mode === "edit")`, or `fetch(url, { method: "GET" })` in one file and `"GET"` again in another.
- Good: `export const EDIT_MODE = "edit";` in the module that owns modes, then `if (mode === EDIT_MODE)`;
  for a closed set `export const MODES = ["edit", "play"] as const;` with `type Mode = (typeof MODES)[number]`.

## Baseline

Findings that predate these rules are suppressed in `eslint-suppressions.json` (ESLint's bulk
suppressions, per file and rule). The baseline only shrinks: `scripts/type-assertions-baseline.sh`
(a step of `npm run verify`) fails when a count or an entry is higher than on `origin/main`, and ESLint
fails on a suppression that no longer occurs. After removing casts run
`npx eslint --prune-suppressions .` and commit the smaller file; never run `--suppress-all` to silence a new finding.
