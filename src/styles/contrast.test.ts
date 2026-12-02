import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const tokensCss = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");

const LIGHT_BLOCK = /^:root \{[\s\S]*?^\}/m;
const DARK_BLOCK = /^:root\[data-theme="dark"\] \{[\s\S]*?^\}/m;
const TEXT_MIN = 4.5;
const NON_TEXT_MIN = 3;

function block(pattern: RegExp): string {
  const match = pattern.exec(tokensCss);
  if (!match) throw new Error(`tokens.css has no block for ${pattern}`);
  return match[0];
}

const lightBlock = block(LIGHT_BLOCK);
const darkBlock = block(DARK_BLOCK);

function token(themeBlock: string, name: string): string {
  const own = new RegExp(`${name}:\\s*([^;]+);`).exec(themeBlock)?.[1];
  const value = (own ?? new RegExp(`${name}:\\s*([^;]+);`).exec(lightBlock)?.[1])?.trim();
  if (value === undefined) throw new Error(`${name} is not defined`);
  const alias = /^var\((--[a-z-]+)\)$/.exec(value);
  return alias?.[1] ? token(themeBlock, alias[1]) : value;
}

function channel(hex: string, start: number): number {
  const c = parseInt(hex.slice(start, start + 2), 16) / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(color: string): number {
  const hex = color.replace("#", "");
  if (!/^[0-9a-f]{6}$/i.test(hex)) throw new Error(`not a #rrggbb colour: ${color}`);
  return 0.2126 * channel(hex, 0) + 0.7152 * channel(hex, 2) + 0.0722 * channel(hex, 4);
}

function contrast(a: string, b: string): number {
  const [la, lb] = [luminance(a), luminance(b)];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const themes = [
  { name: "light", css: lightBlock },
  { name: "dark", css: darkBlock },
] as const;

describe.each(themes)("contrast in the $name theme", ({ css }) => {
  const get = (name: string) => token(css, name);
  const grounds = ["--gl-surface", "--gl-ground", "--gl-raised"];

  it.each(grounds)("accent text reads on %s", (ground) => {
    expect(contrast(get("--gl-accent-text"), get(ground))).toBeGreaterThanOrEqual(TEXT_MIN);
  });

  it.each(grounds)("muted text reads on %s", (ground) => {
    expect(contrast(get("--gl-muted"), get(ground))).toBeGreaterThanOrEqual(TEXT_MIN);
  });

  it.each(grounds)("the focus ring shows on %s", (ground) => {
    expect(contrast(get("--gl-focus"), get(ground))).toBeGreaterThanOrEqual(NON_TEXT_MIN);
  });

  it.each(grounds)("a field border shows on %s", (ground) => {
    expect(contrast(get("--gl-field-line"), get(ground))).toBeGreaterThanOrEqual(NON_TEXT_MIN);
  });

  it("measures a known pair (black on white is 21:1)", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
  });

  it("flags the old accent as focus ring (2.0:1 on white)", () => {
    expect(contrast("#ff9f7f", "#ffffff")).toBeLessThan(NON_TEXT_MIN);
  });
});
