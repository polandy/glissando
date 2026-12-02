import { describe, expect, it } from "vitest";
import { cutAtLifts } from "./cut-at-lifts";

const MIN_SLIDE_MS = 10;

describe("cutAtLifts", () => {
  it("moves the nearest boundary between two automatic slides onto a lift", () => {
    const durationsMs = [1000, 1000, 1000];
    const automatic = [true, true, true];

    const result = cutAtLifts(durationsMs, automatic, [900], MIN_SLIDE_MS);

    expect(result).toEqual([900, 1100, 1000]);
    expect(result.reduce((sum, value) => sum + value, 0)).toBe(3000);
  });

  it("skips a lift when moving the nearest boundary would drop a slide below the minimum", () => {
    const durationsMs = [1000, 1000, 1000];
    const automatic = [true, true, true];

    const result = cutAtLifts(durationsMs, automatic, [900], 950);

    expect(result).toEqual(durationsMs);
  });

  it("never moves a boundary that touches a chosen duration, even when it sits closer to the lift", () => {
    const durationsMs = [1000, 1000, 1000, 1000];
    const automatic = [false, true, true, true];

    // 1050 is 50 ms from the forbidden own|automatic boundary but 950 ms from the next one at 2000.
    const result = cutAtLifts(durationsMs, automatic, [1050], MIN_SLIDE_MS);

    expect(result[0]).toBe(1000);
    expect(result).toEqual([1000, 50, 1950, 1000]);
  });

  it("keeps the total when a dedicated chapter slide plays right before the boundary's next slide", () => {
    const durationsMs = [1000, 1000, 1000];
    const automatic = [true, true, true];
    const chapterBeforeSecond = { beforeMs: [0, 500, 0], ownMs: [0, 0, 0] };

    const result = cutAtLifts(durationsMs, automatic, [900], MIN_SLIDE_MS, chapterBeforeSecond);

    expect(result).toEqual([900, 1100, 1000]);
  });

  it("applies lifts one after another, each onto the boundaries left by the one before", () => {
    const durationsMs = [1000, 1000, 1000];
    const automatic = [true, true, true];

    const result = cutAtLifts(durationsMs, automatic, [850, 950], MIN_SLIDE_MS);

    expect(result).toEqual([950, 1050, 1000]);
    expect(result.reduce((sum, value) => sum + value, 0)).toBe(3000);
  });

  it("picks each lift's nearest boundary afresh, after the moves the lifts before it made", () => {
    const durationsMs = [1000, 1000, 1000, 1000];
    const automatic = [true, true, true, true];

    // Stale: lift 1400 vs old 1000 is 400 ms, beating 2000 at 600 ms; vs new 700 it is 700 ms.
    const result = cutAtLifts(durationsMs, automatic, [700, 1400], MIN_SLIDE_MS);

    expect(result).toEqual([700, 700, 1600, 1000]);
    expect(result.reduce((sum, value) => sum + value, 0)).toBe(4000);
  });

  it("leaves the durations unchanged where no boundary sits between two automatic slides", () => {
    const durationsMs = [1000, 1000];
    const automatic = [false, false];

    const result = cutAtLifts(durationsMs, automatic, [500], MIN_SLIDE_MS);

    expect(result).toEqual(durationsMs);
  });
});
