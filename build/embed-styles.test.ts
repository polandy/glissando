import { describe, expect, it } from "vitest";
import { embedStyles } from "./embed-styles.ts";

const ROOT_CLASS = "glissando-embed";
const TOKENS = `:root {
  --gl-player-bg: #000000;
  --gl-accent: #e8623d;
  --gl-ink: #221d33;
}
`;

function styles(pageCss: string): string {
  return embedStyles(pageCss, TOKENS, ROOT_CLASS);
}

/** What a page rule becomes, without the token rule before it and on one line. */
function rewritten(pageCss: string): string {
  const tokenRule = `.${ROOT_CLASS}{}`;
  const css = styles(pageCss);
  expect(css.startsWith(tokenRule)).toBe(true);
  return css.slice(tokenRule.length).replace(/\s+/g, " ").trim();
}

describe("embedStyles", () => {
  it("declares the page's tokens on the root class, not on :root", () => {
    const css = styles(".stage { background: var(--gl-player-bg); }");

    expect(css).toContain(".glissando-embed{--gl-player-bg:#000000}");
    expect(css).not.toContain(":root");
    expect(css).not.toContain("--gl-ink");
  });

  it.each([
    [".card { margin: 0; }", ".glissando-embed .card { margin: 0; }"],
    [
      ".controls button:hover { margin: 0; }",
      ".glissando-embed .controls button:hover { margin: 0; }",
    ],
    [
      ".track::before,\n.progress { top: 8px; }",
      ".glissando-embed .track::before, .glissando-embed .progress { top: 8px; }",
    ],
    [
      ".icon:is(.filled, .bold) { margin: 0; }",
      ".glissando-embed .icon:is(.filled, .bold) { margin: 0; }",
    ],
    [
      ".body, .html-card { margin: 0; }",
      ".glissando-embed .body, .glissando-embed .html-card { margin: 0; }",
    ],
    ["[hidden] { display: none; }", ".glissando-embed [hidden] { display: none; }"],
    ["/* .a, html { } */\n.card { margin: 0; }", ".glissando-embed .card { margin: 0; }"],
  ])("puts the root class in front of every selector: %s", (pageCss, expected) => {
    expect(rewritten(pageCss)).toBe(expected);
  });

  it("turns the html and body rule into the root's own", () => {
    expect(rewritten("html,\nbody {\n  margin: 0;\n  height: 100%;\n  line-height: 1;\n}")).toBe(
      ".glissando-embed { position: relative; outline: none; margin: 0; line-height: 1; }",
    );
  });

  it("draws no focus ring around the root", () => {
    expect(rewritten("html, body { margin: 0; }\n.card { margin: 0; }")).toMatch(
      /^\.glissando-embed \{[^}]*\boutline: none;[^}]*\} \.glissando-embed \.card \{ margin: 0; \}$/,
    );
  });

  it("hides the controls by the attribute on the root", () => {
    expect(rewritten('[data-controls="hidden"] .controls { opacity: 0; }')).toBe(
      '.glissando-embed[data-controls="hidden"] .controls { opacity: 0; }',
    );
    expect(rewritten('[data-controls="hidden"] body { cursor: none; }')).toBe(
      '.glissando-embed[data-controls="hidden"] { cursor: none; }',
    );
  });

  it("scopes a rule on both of the root's attributes to the root", () => {
    expect(rewritten('[data-state="playing"][data-controls="hidden"] .close { opacity: 0; }')).toBe(
      '.glissando-embed[data-state="playing"][data-controls="hidden"] .close { opacity: 0; }',
    );
  });

  it.each([
    [
      ".a:is(.b, :not(.c)) { margin: 0; }",
      ".glissando-embed .a:is(.b, :not(.c)) { margin: 0; }",
    ],
    [
      '.a[title=","], .b { margin: 0; }',
      '.glissando-embed .a[title=","], .glissando-embed .b { margin: 0; }',
    ],
  ])("splits a selector list only between its selectors: %s", (pageCss, expected) => {
    expect(rewritten(pageCss)).toBe(expected);
  });

  it.each(['[data-state="playing"] .made', '[data-state="playing"] button'])(
    "scopes a descendant of the root's attribute to the root: %s",
    (selector) => {
      expect(rewritten(`${selector} { margin: 0; }`)).toBe(
        `.glissando-embed${selector} { margin: 0; }`,
      );
    },
  );

  it.each([
    '[data-state="playing"]',
    '[data-state="playing"] > .made',
    '[data-state="playing"]:hover .made',
    '[data-state="playing"].wide .made',
    "[data-state=playing] .made",
    "[data-state] .made",
    ':not([data-state="playing"]) .made',
    '.card [data-controls="hidden"] .made',
  ])("refuses a root attribute in a shape it cannot rewrite: %s", (selector) => {
    expect(() => styles(`${selector} { margin: 0; }`)).toThrow(
      `"${selector}": add its rule to embedStyles`,
    );
  });

  it("keeps the reduced-motion block with its rule scoped", () => {
    expect(
      rewritten("@media (prefers-reduced-motion: reduce) { .controls { transition: none; } }"),
    ).toBe(
      "@media (prefers-reduced-motion: reduce) { .glissando-embed .controls { transition: none; } }",
    );
  });

  it("pins nothing to the viewport", () => {
    expect(rewritten(".stage { position: fixed; inset: 0; }")).toBe(
      ".glissando-embed .stage { position: absolute; inset: 0; }",
    );
    expect(() => styles(".stage { position: fixed !important; }")).toThrow(
      /\.stage.*add its rule to embedStyles/,
    );
  });

  it("drops the noscript rule", () => {
    expect(rewritten("noscript p { margin: 15vh auto; }\n.card { margin: 0; }")).toBe(
      ".glissando-embed .card { margin: 0; }",
    );
  });

  it.each(["body", "html .card", ".card, body", "body.wide > .card", ":root .card"])(
    "refuses a selector that names body outside its table: %s",
    (selector) => {
      expect(() => styles(`${selector} { margin: 0; }`)).toThrow(
        `"${selector}": add its rule to embedStyles`,
      );
    },
  );

  it.each([
    ["@supports (display: grid) { .card { margin: 0; } }", "@supports (display: grid)"],
    ['@import "other.css";\n.card { margin: 0; }', '@import "other.css"'],
    ["@media print { @page { margin: 0; } }", "@page"],
  ])("refuses an at-rule it does not know: %s", (pageCss, named) => {
    expect(() => styles(pageCss)).toThrow(`"${named}": add its rule to embedStyles`);
  });

  it("refuses a rule nested inside another", () => {
    expect(() => styles(".card { margin: 0; &:hover { margin: 1px; } }")).toThrow(
      '".card": add its rule to embedStyles',
    );
  });

  it("refuses css whose braces do not match", () => {
    expect(() => styles(".card { margin: 0;")).toThrow(/\.card.*closing brace/);
  });
});
