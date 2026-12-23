import { describe, expect, it } from "vitest";
import type { SampleTrackId } from "./sample-tracks";
import { suggestSong } from "./suggest-song";

const NOTHING: ReadonlySet<SampleTrackId> = new Set();
const POOL_USED_ONCE: readonly SampleTrackId[] = [
  "before-the-world-awakens",
  "morning-latitude",
  "through-the-rain-slicked-glass",
  "seven-floors-above",
  "top-down-cruising",
  "hold-the-frame",
];

describe("suggestSong", () => {
  it("suggests the first song of the pool for an empty library", () => {
    expect(suggestSong({ onDevice: NOTHING, usedBefore: [], online: true })).toBe(
      "before-the-world-awakens",
    );
  });

  it("suggests the song the library uses least", () => {
    const usedBefore = [
      ...POOL_USED_ONCE,
      ...POOL_USED_ONCE.filter((id) => id !== "seven-floors-above"),
    ];

    expect(suggestSong({ onDevice: NOTHING, usedBefore, online: true })).toBe("seven-floors-above");
  });

  it("breaks a tie by the pool's order", () => {
    const usedBefore: SampleTrackId[] = ["before-the-world-awakens"];

    expect(suggestSong({ onDevice: NOTHING, usedBefore, online: true })).toBe("morning-latitude");
  });

  it("offline suggests only a song already on this device", () => {
    const onDevice = new Set<SampleTrackId>(["top-down-cruising", "hold-the-frame"]);
    const usedBefore: SampleTrackId[] = ["top-down-cruising"];

    expect(suggestSong({ onDevice, usedBefore, online: false })).toBe("hold-the-frame");
  });

  it("suggests nothing offline without a song on the device", () => {
    expect(suggestSong({ onDevice: NOTHING, usedBefore: [], online: false })).toBeNull();
  });

  it("never suggests a festive or epic song", () => {
    const festiveAndEpic = new Set<SampleTrackId>([
      "arrival-at-dawn",
      "where-the-mountains-meet",
      "the-view-from-the-summit",
    ]);

    expect(suggestSong({ onDevice: festiveAndEpic, usedBefore: [], online: false })).toBeNull();
    expect(suggestSong({ onDevice: NOTHING, usedBefore: POOL_USED_ONCE, online: true })).toBe(
      "before-the-world-awakens",
    );
  });
});
