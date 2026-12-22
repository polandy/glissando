import { describe, expect, it } from "vitest";
import { slideIndexAt } from "./page-timeline";

describe("slideIndexAt", () => {
  const starts = [0, 5, 12];

  it("is the first slide before and at time zero", () => {
    expect(slideIndexAt(starts, -1)).toBe(0);
    expect(slideIndexAt(starts, 0)).toBe(0);
  });

  it("is a slide from its start until the next one starts", () => {
    expect(slideIndexAt(starts, 4.999)).toBe(0);
    expect(slideIndexAt(starts, 5)).toBe(1);
    expect(slideIndexAt(starts, 11.999)).toBe(1);
  });

  it("is the last slide at and past the last start", () => {
    expect(slideIndexAt(starts, 12)).toBe(2);
    expect(slideIndexAt(starts, 60)).toBe(2);
  });

  it("is the first slide for a slideshow without slides", () => {
    expect(slideIndexAt([], 3)).toBe(0);
  });
});
