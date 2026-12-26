import { describe, expect, it } from "vitest";
import { InvalidPictureLengthError, OWN_SECONDS_PICTURE_LENGTH } from "./picture-length";
import {
  setOwnSecondsPerPicture,
  setPictureLength,
  setSecondsPerPicture,
  setSlideshowMotion,
} from "./slideshow-edits-timing";
import type { StoredSlideshow } from "./stored-slideshow";

const SLIDESHOW: StoredSlideshow = {
  id: "show",
  title: "July 2025",
  createdAt: "2025-07-02T00:00:00Z",
  pictures: [
    {
      id: "a",
      capturedAt: "2025-07-01T10:00:00Z",
      width: 1,
      height: 1,
      fileName: "a.jpg",
      colours: { veil: "#404040", accent: "#C0C0C0" },
    },
  ],
  songs: [{ id: "m1", fileName: "generated.mp3", durationMs: 204_000, mimeType: "audio/mpeg" }],
  secondsPerPicture: 5,
};

describe("setPictureLength", () => {
  it("lets the pictures last their own seconds with music", () => {
    expect(setPictureLength(SLIDESHOW, OWN_SECONDS_PICTURE_LENGTH)).toEqual({
      ...SLIDESHOW,
      pictureLength: "seconds",
    });
  });

  it("deletes the field when the pictures fill the music again", () => {
    const ownSeconds = setPictureLength(SLIDESHOW, OWN_SECONDS_PICTURE_LENGTH);

    expect(setPictureLength(ownSeconds, undefined)).toEqual(SLIDESHOW);
    expect(setPictureLength(ownSeconds, undefined)).not.toHaveProperty("pictureLength");
  });

  it("refuses a value that is no picture length", () => {
    expect(() => setPictureLength(SLIDESHOW, "fill" as never)).toThrow(InvalidPictureLengthError);
  });
});

describe("setSecondsPerPicture", () => {
  it("sets how long each picture without a chosen duration stays", () => {
    expect(setSecondsPerPicture(SLIDESHOW, 6.5)).toEqual({ ...SLIDESHOW, secondsPerPicture: 6.5 });
  });

  it.each([1.5, 15.5, 4.25, Number.NaN])(
    "refuses %s, off the half-second steps from 2 to 15 s",
    (seconds) => {
      expect(() => setSecondsPerPicture(SLIDESHOW, seconds)).toThrow(RangeError);
    },
  );
});

describe("setOwnSecondsPerPicture", () => {
  it("stores seconds and the seconds mode together", () => {
    expect(setOwnSecondsPerPicture(SLIDESHOW, 9.5)).toEqual({
      ...SLIDESHOW,
      secondsPerPicture: 9.5,
      pictureLength: "seconds",
    });
  });

  it("a length set under Calm leaves the mood and keeps its transition and motion", () => {
    const set = setOwnSecondsPerPicture({ ...SLIDESHOW, mood: "calm", transition: "push-left" }, 4);

    expect(set).not.toHaveProperty("mood");
    expect(set).not.toHaveProperty("transition");
    expect(set).toMatchObject({ motion: "gentle", pictureLength: "seconds", secondsPerPicture: 4 });
  });

  it("refuses a length off the half-second steps", () => {
    expect(() => setOwnSecondsPerPicture(SLIDESHOW, 4.25)).toThrow(RangeError);
  });
});

describe("setSlideshowMotion", () => {
  it("sets and clears the slideshow's motion", () => {
    const strong = setSlideshowMotion(SLIDESHOW, "strong");

    expect(strong).toEqual({ ...SLIDESHOW, motion: "strong" });
    const automatic = setSlideshowMotion(strong, undefined);
    expect(automatic).toEqual(SLIDESHOW);
    expect(automatic).not.toHaveProperty("motion");
  });

  it("refuses a value that is no motion, naming the slideshow", () => {
    expect(() => setSlideshowMotion(SLIDESHOW, "wild" as never)).toThrow('slideshow "show" motion');
  });
});
