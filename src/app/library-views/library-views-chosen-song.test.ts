import { describe, expect, it } from "vitest";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import { slideshowDetails } from "./library-views";

const music = { id: "m", fileName: "Sommer.mp3", durationMs: 30_000, mimeType: "audio/mpeg" };
const suggested = { ...music, sampleTrack: "before-the-world-awakens" };
const stored: StoredSlideshow = {
  id: "show",
  title: "Juli 2025",
  createdAt: "2026-10-08T12:00:00Z",
  pictures: [
    {
      id: "p1",
      capturedAt: "2025-07-01T10:00:00Z",
      width: 300,
      height: 200,
      fileName: "a.jpg",
      colours: { veil: "#404040", accent: "#C0C0C0" },
    },
  ],
  songs: [],
  secondsPerPicture: 4,
};

describe("slideshowDetails, a song Glissando chose", () => {
  const chosen = (songs: StoredSlideshow["songs"]) =>
    slideshowDetails({ ...stored, songs }, () => "", "en", true).songChosenForYou;

  it("says so while the sample song is the only song", () => {
    expect(chosen([suggested])).toBe(true);
  });

  it("does not for an own song, or once another song joined", () => {
    expect(chosen([music])).toBe(false);
    expect(chosen([suggested, { ...music, id: "m2" }])).toBe(false);
  });
});
