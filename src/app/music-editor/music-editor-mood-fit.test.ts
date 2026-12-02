import { describe, expect, it } from "vitest";
import type { MusicBeats } from "../../beats";
import type { StoredPicture, StoredSlideshow } from "../../library/stored-slideshow";
import type { BeatsStatus } from "../beats/music-beats-known";
import { pictureLengthNotice } from "./picture-length-notice";
import { playlistView } from "./playlist-view";

/** 105 BPM: calm's 4-beat step is ~2.286 s, closest to its 7 s target at 3 steps, ~6.857 s. */
const KNOWN_105_BPM: MusicBeats = {
  kind: "beats",
  beatsMs: Array.from({ length: 200 }, (_, beat) => Math.round((beat * 60_000) / 105)),
  beatsPerMinute: 105,
};
const FOUND: BeatsStatus = { kind: "known", beats: KNOWN_105_BPM };

function slideshow(own: Partial<StoredSlideshow> = {}): StoredSlideshow {
  const pictures: StoredPicture[] = ["a", "b", "c", "d"].map((id) => ({
    id,
    capturedAt: "2025-07-01T10:00:00Z",
    width: 1,
    height: 1,
    fileName: `${id}.jpg`,
    colours: { veil: "#404040", accent: "#C0C0C0" },
  }));
  return {
    id: "show",
    title: "Summer",
    createdAt: "2025-07-02T00:00:00Z",
    pictures,
    // A leftover single setting (MOOD.md) that must not leak into the mood's own text.
    secondsPerPicture: 5,
    mood: "calm",
    songs: [{ id: "m1", fileName: "generated.wav", durationMs: 120_000, mimeType: "audio/wav" }],
    ...own,
  };
}

describe("the picture-length notice under a mood (MOOD.md)", () => {
  it("shrinks the mood's pace to end with a shorter song instead of outlasting it (ADR-0047)", () => {
    // Calm's ~6.857 s outlasts 20 s, but ~4.571 s stays at the 2/3 floor, so they shrink to it.
    const show = slideshow({
      songs: [{ id: "m1", fileName: "generated.wav", durationMs: 20_000, mimeType: "audio/wav" }],
    });

    expect(pictureLengthNotice(playlistView(show, new Map([["m1", FOUND]])))).toEqual({
      kind: "fitted",
      shareMs: 5000,
    });
  });
});
