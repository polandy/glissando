import { tokenDeclarations } from "./export-player-bundle.ts";

const COMMENT = /\/\*[\s\S]*?\*\//g;
/** A comma between selectors, not one inside `:is(…)`. */
const SELECTOR_SEPARATOR = /\s*,\s*(?![^(]*\))/;
const MEDIA_RULE = /^@media\b/;
/** Names the page itself, which the embed does not own; `.body` and `.html-card` do not. */
const PAGE_ELEMENT = /(?<![\w.#-])(?:html|body)(?![\w-])|:root\b/;
/** An element inside a root that carries the page's state attributes. */
const IN_ROOT_WITH_STATE = /^(?:\[data-(?:state|controls)="[\w-]+"\])+ \./;
const HEIGHT_DECLARATION = /(?<![\w-])height\s*:[^;]*;?\s*/g;
const FIXED_POSITION = /(?<![\w-])position\s*:\s*fixed\s*(?=;|$)/g;
const LEFT_FIXED = /(?<![\w-])position\s*:[^;]*fixed/i;

interface Rule {
  readonly prelude: string;
  readonly body: string;
}

/** The player page's CSS and the tokens it uses, all under `.rootClass`; EMBED.md, "The stylesheet". */
export function embedStyles(pageCss: string, tokensCss: string, rootClass: string): string {
  const css = pageCss.replace(COMMENT, "");
  const root = `.${rootClass}`;
  const tokens = tokenDeclarations(tokensCss, css).replace(":root", root);
  return `${tokens}\n${scopedRules(css, root)}\n`;
}

function scopedRules(css: string, root: string): string {
  return topLevelRules(css)
    .map((rule) => scopedRule(rule, root))
    .filter((rule) => rule !== "")
    .join("\n\n");
}

function scopedRule({ prelude, body }: Rule, root: string): string {
  if (MEDIA_RULE.test(prelude)) return `${prelude} {\n${scopedRules(body, root)}\n}`;
  if (prelude.startsWith("@") || body.includes("{")) throw unknownRule(prelude);
  const declarations = body.replace(FIXED_POSITION, "position: absolute");
  if (LEFT_FIXED.test(declarations)) throw unknownRule(prelude);
  const selectors = prelude.split(SELECTOR_SEPARATOR);
  switch (selectors.join(", ")) {
    case "html, body":
      return `${root} {\n  position: relative;\n  outline: none;${declarations.replace(HEIGHT_DECLARATION, "")}}`;
    case "noscript p":
      return "";
    case '[data-controls="hidden"] body':
      return `${root}[data-controls="hidden"] {${declarations}}`;
  }
  if (PAGE_ELEMENT.test(prelude)) throw unknownRule(prelude);
  const scoped = (selector: string) =>
    IN_ROOT_WITH_STATE.test(selector) ? `${root}${selector}` : `${root} ${selector}`;
  return `${selectors.map(scoped).join(",\n")} {${declarations}}`;
}

function topLevelRules(css: string): Rule[] {
  const rules: Rule[] = [];
  let rest = css.trim();
  while (rest !== "") {
    const statementEnd = rest.search(/[;{]/);
    const prelude = (statementEnd < 0 ? rest : rest.slice(0, statementEnd)).trim();
    if (rest[statementEnd] !== "{") throw unknownRule(prelude);
    const end = closingBrace(rest, statementEnd);
    if (end < 0) throw new Error(`the page's CSS rule "${prelude}" has no closing brace`);
    rules.push({ prelude, body: rest.slice(statementEnd + 1, end) });
    rest = rest.slice(end + 1).trim();
  }
  return rules;
}

/** Where the block opened at `open` ends, or -1. */
function closingBrace(css: string, open: number): number {
  let depth = 0;
  for (let index = open; index < css.length; index++) {
    if (css[index] === "{") depth++;
    if (css[index] === "}" && --depth === 0) return index;
  }
  return -1;
}

function unknownRule(selector: string): Error {
  return new Error(
    `the embed's stylesheet cannot scope the page's CSS rule "${selector}": add its rule to embedStyles`,
  );
}
