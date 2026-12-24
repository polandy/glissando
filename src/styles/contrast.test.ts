import { describe, expect, it } from "vitest";
import { contrast, NON_TEXT_MIN, parseColor, TEXT_MIN, themes } from "./token-contrast";

describe.each(themes)("contrast in the $name theme", ({ css }) => {
  const get = (name: string) => parseColor(css, name.startsWith("--") ? `var(${name})` : name);
  const grounds = ["--gl-surface", "--gl-ground", "--gl-raised"];

  it.each(grounds)("accent text reads on %s", (ground) => {
    expect(contrast(get("--gl-accent-text"), get(ground))).toBeGreaterThanOrEqual(TEXT_MIN);
  });

  it.each(grounds)("muted text reads on %s", (ground) => {
    expect(contrast(get("--gl-muted"), get(ground))).toBeGreaterThanOrEqual(TEXT_MIN);
  });

  it.each(grounds)("a field border shows on %s", (ground) => {
    expect(contrast(get("--gl-field-line"), get(ground))).toBeGreaterThanOrEqual(NON_TEXT_MIN);
  });

  it.each(["--gl-hover", "--gl-accent-tint"])("ink reads on a badge filled with %s", (fill) => {
    expect(contrast(get("--gl-ink"), get(fill))).toBeGreaterThanOrEqual(TEXT_MIN);
  });

  it("measures a known pair (black on white is 21:1)", () => {
    expect(contrast(get("black"), get("white"))).toBeCloseTo(21, 5);
  });

  it("flags the old accent as focus ring (2.0:1 on white)", () => {
    expect(contrast(parseColor(css, "#ff9f7f"), get("white"))).toBeLessThan(NON_TEXT_MIN);
  });
});
