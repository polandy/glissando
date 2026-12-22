import { describe, expect, it } from "vitest";
import { findGrowth } from "./baseline-growth.ts";

const entry = (count: number) => ({ "glissando/no-double-cast": { count } });
const MAGIC = "glissando-strings/no-magic-string";
const magic = (count: number) => ({ [MAGIC]: { count } });

describe("findGrowth", () => {
  const base = { "src/a.ts": entry(2) };

  it("is empty for an unchanged baseline", () => {
    expect(findGrowth(base, base)).toEqual([]);
  });

  it("is empty when a count shrinks or an entry goes", () => {
    expect(findGrowth(base, { "src/a.ts": entry(1) })).toEqual([]);
    expect(findGrowth(base, {})).toEqual([]);
  });

  it("reports a higher count", () => {
    expect(findGrowth(base, { "src/a.ts": entry(3) })).toEqual([
      "src/a.ts glissando/no-double-cast: 2 -> 3",
    ]);
  });

  it("reports a new file", () => {
    expect(findGrowth(base, { ...base, "src/b.ts": entry(1) })).toEqual([
      "src/b.ts glissando/no-double-cast: 0 -> 1",
    ]);
  });

  it("accepts a rule new to the base as its first baseline", () => {
    const head = { "src/a.ts": { ...entry(2), ...magic(3) } };
    expect(findGrowth(base, head)).toEqual([]);
  });

  it("reports a first baseline for a rule not exempted from the guard", () => {
    const head = { "src/a.ts": { ...entry(2), "glissando/no-explicit-any": { count: 1 } } };
    expect(findGrowth(base, head)).toEqual(["src/a.ts glissando/no-explicit-any: 0 -> 1"]);
  });

  it("reports a baselined rule grown by one", () => {
    const withMagic = { "src/a.ts": { ...entry(2), ...magic(2) } };
    const head = { "src/a.ts": { ...entry(2), ...magic(3) } };
    expect(findGrowth(withMagic, head)).toEqual([`src/a.ts ${MAGIC}: 2 -> 3`]);
  });

  it("reports a baselined rule in a new file", () => {
    const withMagic = { "src/a.ts": magic(2) };
    const head = { ...withMagic, "src/b.ts": magic(1) };
    expect(findGrowth(withMagic, head)).toEqual([`src/b.ts ${MAGIC}: 0 -> 1`]);
  });
});
