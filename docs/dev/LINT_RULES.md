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
