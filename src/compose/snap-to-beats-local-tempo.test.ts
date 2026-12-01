import { describe, expect, it } from "vitest";
import { snapToBeats } from "./snap-to-beats";

describe("snapToBeats around a tempo change", () => {
  it("measures the half-beat phrase tolerance by the beats around the cut, not the whole list", () => {
    // Locally a beat is 250 ms: beat 5250 is 50 ms away, phrase start 5000 is 200 ms (> 50 + 125).
    const beatsMs = [
      0,
      1000,
      2000,
      3000,
      4000,
      ...Array.from({ length: 8 }, (_, n) => 4250 + n * 250),
    ];
    expect(snapToBeats([5200, 800], [true, true], beatsMs, 100)).toEqual([5250, 750]);
  });
});
