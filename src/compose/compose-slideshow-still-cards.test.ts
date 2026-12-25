import { describe, expect, it } from "vitest";
import type { PictureFocus } from "../library/picture-focus";
import type { StoredCard, StoredPicture, StoredSlideshow } from "../library/stored-slideshow";
import { MIN_KEN_BURNS_ZOOM, type Slideshow } from "../player/slideshow";
import { pictureSlide } from "../player/testing/picture-slide";
import { autoKenBurns } from "./auto-ken-burns";
import { composeSlideshow } from "./compose-slideshow";
import { NO_SONG_BEATS } from "./playlist";
import { NO_SONG_LOUDNESS } from "./song-loudness";

function picture(id: string, overrides: Partial<StoredPicture> = {}): StoredPicture {
  return {
    id,
    capturedAt: "2025-07-01T10:00:00Z",
    fileName: `${id}.jpg`,
    width: 400,
    height: 300,
    colours: { veil: "#404040", accent: "#C0C0C0" },
    ...overrides,
  };
}

/** A clip too short to carry a chapter card, so the chapter gets a slide of its own. */
const SHORT_CLIP = { mediaId: "clip", sourceMs: 500, startMs: 0, endMs: 500 };

const PICTURES = [picture("a"), picture("b", { video: SHORT_CLIP }), picture("c")];

function card(title: string, pictureId: string, motion = true): StoredCard {
  return {
    title,
    style: "quiet",
    position: "bottom-left",
    entrance: "slow-fade",
    background: { kind: "picture", pictureId, fade: 60, tint: "picture" },
    motion,
  };
}

function storedSlideshow(overrides: Partial<StoredSlideshow> = {}): StoredSlideshow {
  return {
    id: "s1",
    title: "July 2025",
    createdAt: "2025-07-21T00:00:00Z",
    pictures: PICTURES,
    songs: [],
    secondsPerPicture: 5,
    openingCard: card("Title", "c"),
    closingCard: card("Closing", "a"),
    addedChapters: [{ beforePictureId: "b", title: "Chapter" }],
    ...overrides,
  };
}

const sources = {
  picture: (id: string) => `pictures/${id}.jpg`,
  music: (id: string) => `music/${id}.mp3`,
  video: (id: string) => `videos/${id}.mp4`,
};

const NO_FOCUS: ReadonlyMap<string, PictureFocus> = new Map();

function composed(stored: StoredSlideshow): Slideshow {
  return composeSlideshow(stored, sources, NO_FOCUS, NO_SONG_BEATS, NO_SONG_LOUDNESS, "en");
}

/** The three card slides of their own, in play order: title, chapter, closing. */
function cardMotions(stored: StoredSlideshow) {
  const { slides } = composed(stored);
  // a, chapter, b (video), c, between the title slide and the closing slide.
  expect(slides).toHaveLength(6);
  return [slides[0], slides[2], slides[5]].map((slide) => pictureSlide(slide).kenBurns);
}

const STILL_FRAMING = { zoom: MIN_KEN_BURNS_ZOOM, centerX: 0.5 };

function standardMotions() {
  const [first, video, last] = PICTURES as [StoredPicture, StoredPicture, StoredPicture];
  return [autoKenBurns(0, last), autoKenBurns(0, video), autoKenBurns(PICTURES.length, first)];
}

describe("composeSlideshow and the motion of title, closing and chapter slides", () => {
  it("no motion holds the picture of a title slide, a closing slide and a chapter slide still", () => {
    for (const motion of cardMotions(storedSlideshow({ motion: "none" }))) {
      expect(motion.from).toMatchObject(STILL_FRAMING);
      expect(motion.to).toEqual(motion.from);
    }
  });

  it("no motion holds the picture of a title slide whose card does not move still", () => {
    const stored = storedSlideshow({ motion: "none", openingCard: card("Title", "c", false) });
    const [title] = cardMotions(stored);

    expect(title?.to).toEqual(title?.from);
  });

  it.each([["gentle"], ["strong"], [undefined]] as const)(
    "gentle, strong and an absent motion keep the standard motion on these slides: %s",
    (motion) => {
      const stored = storedSlideshow(motion === undefined ? {} : { motion });

      expect(cardMotions(stored)).toEqual(standardMotions());
    },
  );

  it.each([["calm"], ["lively"]] as const)(
    "a mood keeps the standard motion on these slides: %s",
    (mood) => {
      expect(cardMotions(storedSlideshow({ mood, motion: "none" }))).toEqual(standardMotions());
    },
  );
});
