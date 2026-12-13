import { describe, expect, it } from "vitest";
import { findGrowth } from "./baseline-growth.ts";

const entry = (count: number) => ({ "glissando/no-double-cast": { count } });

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

  it("reports a new rule in a known file", () => {
    const head = { "src/a.ts": { ...entry(2), "glissando/cast-needs-reason": { count: 1 } } };
    expect(findGrowth(base, head)).toEqual(["src/a.ts glissando/cast-needs-reason: 0 -> 1"]);
  });
});
