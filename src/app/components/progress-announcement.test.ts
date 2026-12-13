import { describe, expect, it } from "vitest";
import { announcedPercent } from "./progress-announcement";

describe("announcedPercent", () => {
  it.each([
    [0, 0],
    [0.099, 0],
    [0.1, 10],
    [0.37, 30],
    [1, 100],
    [1.5, 100],
    [-1, 0],
  ])("rounds %f down to the step: %i", (fraction, expected) => {
    expect(announcedPercent(fraction)).toBe(expected);
  });
});
