import { describe, expect, it } from "vitest";
import { levelMs, syntheticLoudness } from "../../../compose/energy/testing/synthetic-loudness";
import { NO_SONG_BEATS } from "../../../compose/playlist";
import { NO_SONG_LOUDNESS } from "../../../compose/song-loudness";
import type { StoredPicture, StoredSlideshow } from "../../../library/stored-slideshow";
import { moodEnergyPacing, moodEnergyStripData } from "./mood-energy-pacing";

const QUIET_LUFS = -30;
const LOUD_LUFS = -12;

function picture(id: string): StoredPicture {
  return {
    id,
    capturedAt: "2025-07-01T10:00:00Z",
    width: 400,
    height: 300,
    fileName: `${id}.jpg`,
    colours: { veil: "#404040", accent: "#C0C0C0" },
  };
}

function picturesNumbered(count: number): StoredPicture[] {
  return Array.from({ length: count }, (_unused, index) => picture(`p${index}`));
}

function portrait(id: string): StoredPicture {
  return { ...picture(id), width: 300, height: 400 };
}

function storedSlideshow(overrides: Partial<StoredSlideshow> = {}): StoredSlideshow {
  return {
    id: "s1",
    title: "July 2025",
    createdAt: "2025-07-21T00:00:00Z",
    pictures: picturesNumbered(6),
    songs: [],
    secondsPerPicture: 5,
    ...overrides,
  };
}

describe("moodEnergyPacing", () => {
  it("names the range of the automatic durations, equal without music to pace by", () => {
    const result = moodEnergyPacing(storedSlideshow(), undefined, NO_SONG_BEATS, NO_SONG_LOUDNESS);

    expect(result).toEqual({ minMs: 5000, maxMs: 5000, firstLiftUnitIndex: undefined });
  });

  it("leaves a chosen picture length out of the range", () => {
    const [first, ...rest] = picturesNumbered(6) as [StoredPicture, ...StoredPicture[]];
    const stored = storedSlideshow({ pictures: [{ ...first, durationMs: 12_000 }, ...rest] });

    const result = moodEnergyPacing(stored, undefined, NO_SONG_BEATS, NO_SONG_LOUDNESS);

    expect(result).toMatchObject({ minMs: 5000, maxMs: 5000 });
  });

  it("leaves portrait pairs out of the range while single automatic slides exist", () => {
    const stored = storedSlideshow({
      pictures: [portrait("a"), portrait("b"), ...picturesNumbered(2)],
    });

    const result = moodEnergyPacing(stored, undefined, NO_SONG_BEATS, NO_SONG_LOUDNESS);

    expect(result).toMatchObject({ minMs: 5000, maxMs: 5000 });
  });

  it("takes the range from the pairs when no single slide is automatic", () => {
    const stored = storedSlideshow({
      pictures: [portrait("a"), portrait("b")],
    });

    const result = moodEnergyPacing(stored, undefined, NO_SONG_BEATS, NO_SONG_LOUDNESS);

    expect(result).toMatchObject({ minMs: 7500, maxMs: 7500 });
  });

  it("gives an empty range when every picture length is chosen", () => {
    const stored = storedSlideshow({
      pictures: picturesNumbered(2).map((each, index) => ({
        ...each,
        durationMs: 4000 * (index + 1),
      })),
    });

    const result = moodEnergyPacing(stored, undefined, NO_SONG_BEATS, NO_SONG_LOUDNESS);

    expect(result.maxMs).toBe(result.minMs);
  });

  it("stretches the quiet half and compresses the loud half of a 30 s song", () => {
    const stored = storedSlideshow({
      songs: [{ id: "m", fileName: "m.mp3", durationMs: 30_000, mimeType: "audio/mpeg" }],
    });
    const loudness = new Map([
      ["m", syntheticLoudness([...levelMs(QUIET_LUFS, 15_000), ...levelMs(LOUD_LUFS, 15_000)])],
    ]);

    const result = moodEnergyPacing(stored, undefined, NO_SONG_BEATS, loudness);

    expect(result.maxMs).toBeGreaterThan(result.minMs);
  });

  it("finds the slide unit right after the first lift", () => {
    const stored = storedSlideshow({
      songs: [{ id: "m", fileName: "m.mp3", durationMs: 30_000, mimeType: "audio/mpeg" }],
    });
    const loudness = new Map([
      ["m", syntheticLoudness([...levelMs(QUIET_LUFS, 15_000), ...levelMs(LOUD_LUFS, 15_000)])],
    ]);

    const result = moodEnergyPacing(stored, undefined, NO_SONG_BEATS, loudness);

    // ENERGY_SPREAD 2 stretches the quiet half so one slide already reaches the lift at 15 s.
    expect(result.firstLiftUnitIndex).toBe(1);
  });

  it("gives no lift index while none was found", () => {
    const stored = storedSlideshow({
      songs: [{ id: "m", fileName: "m.mp3", durationMs: 30_000, mimeType: "audio/mpeg" }],
    });
    const loudness = new Map([["m", syntheticLoudness(levelMs(QUIET_LUFS, 30_000))]]);

    const result = moodEnergyPacing(stored, undefined, NO_SONG_BEATS, loudness);

    expect(result.firstLiftUnitIndex).toBeUndefined();
  });

  it("paces to the mood's target instead of the slideshow's own seconds per picture", () => {
    const stored = storedSlideshow({ secondsPerPicture: 9 });

    const result = moodEnergyPacing(stored, "lively", NO_SONG_BEATS, NO_SONG_LOUDNESS);

    expect(result).toEqual({ minMs: 3000, maxMs: 3000, firstLiftUnitIndex: undefined });
  });
});

describe("moodEnergyStripData", () => {
  it("marks a tick at every picture change and the preview's own window, without music to pace by", () => {
    const stored = storedSlideshow();

    const result = moodEnergyStripData(stored, undefined, NO_SONG_BEATS, NO_SONG_LOUDNESS);

    expect(result.totalMs).toBe(30_000);
    expect(result.tickMs).toEqual([5000, 10_000, 15_000, 20_000, 25_000]);
    expect(result.liftsMs).toEqual([]);
    expect(result.previewStartMs).toBe(0);
    expect(result.previewEndMs).toBe(20_000);
  });

  it("reads the energy curve itself, quieter near a quiet stretch than near a loud one", () => {
    const stored = storedSlideshow({
      songs: [{ id: "m", fileName: "m.mp3", durationMs: 30_000, mimeType: "audio/mpeg" }],
    });
    const loudness = new Map([
      ["m", syntheticLoudness([...levelMs(QUIET_LUFS, 15_000), ...levelMs(LOUD_LUFS, 15_000)])],
    ]);

    const result = moodEnergyStripData(stored, undefined, NO_SONG_BEATS, loudness);

    expect(result.energyAt(1000)).toBeLessThan(result.energyAt(29_000));
  });

  it("shades the preview's window around the first lift found, not the first pictures", () => {
    const stored = storedSlideshow({
      songs: [{ id: "m", fileName: "m.mp3", durationMs: 30_000, mimeType: "audio/mpeg" }],
    });
    const loudness = new Map([
      ["m", syntheticLoudness([...levelMs(QUIET_LUFS, 15_000), ...levelMs(LOUD_LUFS, 15_000)])],
    ]);

    const result = moodEnergyStripData(stored, undefined, NO_SONG_BEATS, loudness);

    expect(result.liftsMs).toHaveLength(1);
    expect(result.previewEndMs).toBeGreaterThan(result.previewStartMs);
    expect(result.previewEndMs).toBeLessThanOrEqual(result.totalMs);
  });
});
