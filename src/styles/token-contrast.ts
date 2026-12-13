/** Reads colour tokens from tokens.css per theme and measures WCAG contrast; used by the contrast tests. */
import { readFileSync } from "node:fs";

const tokensCss = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");

const LIGHT_BLOCK = /^:root \{[\s\S]*?^\}/m;
const DARK_BLOCK = /^:root\[data-theme="dark"\] \{[\s\S]*?^\}/m;
export const TEXT_MIN = 4.5;
export const NON_TEXT_MIN = 3;

/** An sRGB colour, channels 0–255, alpha 0–1. */
export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

function block(pattern: RegExp): string {
  const match = pattern.exec(tokensCss);
  if (!match) throw new Error(`tokens.css has no block for ${pattern}`);
  return match[0];
}

const lightBlock = block(LIGHT_BLOCK);
const darkBlock = block(DARK_BLOCK);

export const themes = [
  { name: "light", css: lightBlock },
  { name: "dark", css: darkBlock },
] as const;

/** A token's raw value in a theme, following plain `var(--x)` aliases. */
export function token(themeBlock: string, name: string): string {
  const own = new RegExp(`${name}:\\s*([^;]+);`).exec(themeBlock)?.[1];
  const value = (own ?? new RegExp(`${name}:\\s*([^;]+);`).exec(lightBlock)?.[1])?.trim();
  if (value === undefined) throw new Error(`${name} is not defined`);
  const alias = /^var\((--[a-z0-9-]+)\)$/.exec(value);
  return alias?.[1] ? token(themeBlock, alias[1]) : value;
}

const NAMED: Record<string, Rgba> = {
  black: { r: 0, g: 0, b: 0, a: 1 },
  white: { r: 255, g: 255, b: 255, a: 1 },
  transparent: { r: 0, g: 0, b: 0, a: 0 },
};

/** Parses #rrggbb, rgb(r g b / a), a named colour, var(--x) or color-mix(in srgb, A p%, B [q%]). */
export function parseColor(themeBlock: string, value: string): Rgba {
  const text = value.trim();
  const named = NAMED[text];
  if (named) return named;
  const ref = /^var\((--[a-z0-9-]+)\)$/.exec(text);
  if (ref?.[1]) return parseColor(themeBlock, token(themeBlock, ref[1]));
  const hex = /^#([0-9a-f]{6})$/i.exec(text)?.[1];
  if (hex) {
    const at = (i: number) => parseInt(hex.slice(i, i + 2), 16);
    return { r: at(0), g: at(2), b: at(4), a: 1 };
  }
  const rgb = /^rgb\((?<r>\d+) (?<g>\d+) (?<b>\d+)(?: \/ (?<a>[\d.]+))?\)$/.exec(text)?.groups;
  if (rgb) return { r: Number(rgb.r), g: Number(rgb.g), b: Number(rgb.b), a: Number(rgb.a ?? 1) };
  const mix = /^color-mix\(in srgb, (?<a>.+?) (?<pa>\d+)%, (?<b>.+?)(?: (?<pb>\d+)%)?\)$/.exec(
    text,
  )?.groups;
  if (mix) return colorMix(themeBlock, mix);
  throw new Error(`cannot read the colour ${text}`);
}

function colorMix(themeBlock: string, mix: Record<string, string | undefined>): Rgba {
  const a = parseColor(themeBlock, mix.a ?? "");
  const b = parseColor(themeBlock, mix.b ?? "");
  const pa = Number(mix.pa) / 100;
  const pb = mix.pb ? Number(mix.pb) / 100 : 1 - pa;
  const alpha = a.a * pa + b.a * pb;
  const channel = (key: "r" | "g" | "b") =>
    alpha === 0 ? 0 : (a[key] * a.a * pa + b[key] * b.a * pb) / alpha;
  // A sum under 100 % scales the alpha down (CSS Color 5).
  return { r: channel("r"), g: channel("g"), b: channel("b"), a: alpha * Math.min(1, pa + pb) };
}

/** A colour painted over an opaque ground. */
export function over(top: Rgba, ground: Rgba): Rgba {
  const mixChannel = (key: "r" | "g" | "b") => top[key] * top.a + ground[key] * (1 - top.a);
  return { r: mixChannel("r"), g: mixChannel("g"), b: mixChannel("b"), a: 1 };
}

function linear(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function luminance(color: Rgba): number {
  if (color.a !== 1) throw new Error("contrast needs an opaque colour; paint it over a ground");
  return 0.2126 * linear(color.r) + 0.7152 * linear(color.g) + 0.0722 * linear(color.b);
}

export function contrast(a: Rgba, b: Rgba): number {
  const [la, lb] = [luminance(a), luminance(b)];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
