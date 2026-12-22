import { expect, it } from "vitest";
import type { MusicBeats } from "../beats";
import type { PictureFocus } from "../library/picture-focus";
import type { StoredCard, StoredPicture, StoredSlideshow } from "../library/stored-slideshow";
import { sameTimeline } from "../player/same-timeline";
import { isGroundSlide } from "../player/slideshow";
import { composeSlideshow } from "./compose-slideshow";
import { NO_SONG_LOUDNESS } from "./song-loudness";

const LANDSCAPE = { width: 400, height: 300 };
const PORTRAIT = { width: 300, height: 400 };

function picture(id: string, size: typeof LANDSCAPE): StoredPicture {
  return {
    id,
    capturedAt: "2025-07-01T10:00:00Z",
    fileName: `${id}.jpg`,
    ...size,
    colours: { veil: "#404040", accent: "#C0C0C0" },
  };
}

const TITLE_CARD: StoredCard = {
  title: "Summer at the Lake",
  style: "modern",
  position: "centre",
  entrance: "rise",
  background: { kind: "picture", pictureId: "a", fade: 40, tint: "picture" },
  motion: true,
};

const STORED: StoredSlideshow = {
  id: "s1",
  title: "July 2025",
  createdAt: "2025-07-21T00:00:00Z",
  pictures: [
    picture("a", LANDSCAPE),
    picture("b", PORTRAIT),
    picture("c", PORTRAIT),
    picture("d", LANDSCAPE),
    picture("e", PORTRAIT),
  ],
  songs: [{ id: "m1", fileName: "Summer.mp3", durationMs: 60_000, mimeType: "audio/mpeg" }],
  secondsPerPicture: 5,
  openingCard: TITLE_CARD,
};

const BEATS: MusicBeats = {
  kind: "beats",
  beatsMs: Array.from({ length: 120 }, (_, n) => n * 450),
  beatsPerMinute: 133,
};

const SOURCES = {
  picture: (id: string) => `pictures/${id}.jpg`,
  music: (id: string) => `music/${id}.mp3`,
  video: (id: string) => `videos/${id}.mp4`,
};

const SUBJECT: PictureFocus = {
  kind: "subject",
  box: { x: 0.7, y: 0.1, width: 0.2, height: 0.2 },
  foundBy: "face",
};

function composedWith(focus: ReadonlyMap<string, PictureFocus>) {
  return composeSlideshow(STORED, SOURCES, focus, new Map([["m1", BEATS]]), NO_SONG_LOUDNESS, "en");
}

it("composing with focus changes no slide's duration, transition, source or pairing, and no music", () => {
  const without = composedWith(new Map());
  const withFocus = composedWith(new Map(STORED.pictures.map(({ id }) => [id, SUBJECT])));

  expect(without.slides.some((slide) => slide.card !== undefined)).toBe(true);
  expect(without.slides.some((slide) => !isGroundSlide(slide) && slide.partner !== undefined)).toBe(
    true,
  );
  expect(without.music).toHaveLength(1);
  expect(withFocus.slides).not.toEqual(without.slides);
  expect(sameTimeline(without, withFocus)).toBe(true);
});
