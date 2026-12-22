import { describe, expect, it } from "vitest";
import { sameTimeline, TimelineChangedError } from "./same-timeline";
import type { Card, KenBurns, MusicTrack, PictureSlide, Slide, Slideshow } from "./slideshow";
import { slide } from "./slideshow-player-fixtures";

const OTHER_MOTION: KenBurns = {
  from: { zoom: 1.5, centerX: 0.2, centerY: 0.3 },
  to: { zoom: 1, centerX: 0.5, centerY: 0.5 },
  easing: "ease-out",
};

const CARD: Card = {
  title: "July",
  style: "modern",
  position: "centre",
  ink: "light",
  entrance: "rise",
};

const TRACK: MusicTrack = {
  src: "summer.mp3",
  atMs: 0,
  startMs: 0,
  endMs: 600_000,
  fadeInMs: 0,
  fadeOutMs: 0,
  gain: 1,
};

const VIDEO = { src: "clip.mp4", startMs: 0, endMs: 3000, volume: 1 };

const GROUND: Slide = { ground: "#102030", durationMs: 2000, card: CARD };
const WIPED = slide("a.jpg", 4000, 1000);
const PAIR: PictureSlide = {
  ...slide("b.jpg", 5000),
  partner: { image: slide("b2.jpg", 5000).image, kenBurns: slide("b2.jpg", 5000).kenBurns },
};
const CLIP: PictureSlide = { ...slide("c.jpg", 3000), video: VIDEO };

function show(slides: readonly Slide[], music: readonly MusicTrack[] = [TRACK]): Slideshow {
  return { formatVersion: 9, title: "July 2025", music, slides };
}

const SHOWN = show([WIPED, PAIR, CLIP, GROUND]);

/** The shown slideshow with the slide at `index` replaced. */
function withSlide(index: number, replacement: Slide): Slideshow {
  return show(SHOWN.slides.map((shown, at) => (at === index ? replacement : shown)));
}

describe("sameTimeline", () => {
  it("is true when only the motion differs", () => {
    const partner = { image: slide("b2.jpg", 5000).image, kenBurns: OTHER_MOTION };
    const next = show([
      { ...slide("a.jpg", 4000, 1000), kenBurns: OTHER_MOTION },
      { ...PAIR, kenBurns: OTHER_MOTION, partner },
      { ...CLIP, video: { ...VIDEO } },
      GROUND,
    ]);

    expect(sameTimeline(SHOWN, next)).toBe(true);
  });

  it("is true when a card or caption differs", () => {
    const next = show([
      { ...WIPED, caption: "At the lake", card: CARD },
      PAIR,
      CLIP,
      { ...GROUND, card: { ...CARD, title: "August" } },
    ]);

    expect(sameTimeline(SHOWN, next)).toBe(true);
  });

  it("is false for another number of slides", () => {
    expect(sameTimeline(SHOWN, show([WIPED, PAIR, CLIP]))).toBe(false);
    expect(sameTimeline(SHOWN, show([...SHOWN.slides, GROUND]))).toBe(false);
  });

  it("is false for another duration", () => {
    expect(sameTimeline(SHOWN, withSlide(3, { ...GROUND, durationMs: 2001 }))).toBe(false);
  });

  it("is false for another picture source", () => {
    expect(sameTimeline(SHOWN, withSlide(0, slide("z.jpg", 4000, 1000)))).toBe(false);
  });

  it("is false for another partner source or a pair come apart", () => {
    const partner = { image: slide("z.jpg", 5000).image, kenBurns: OTHER_MOTION };

    expect(sameTimeline(SHOWN, withSlide(1, { ...PAIR, partner }))).toBe(false);
    expect(sameTimeline(SHOWN, withSlide(1, slide("b.jpg", 5000)))).toBe(false);
  });

  it("is false for another transition", () => {
    expect(sameTimeline(SHOWN, withSlide(0, slide("a.jpg", 4000, 900)))).toBe(false);
    expect(sameTimeline(SHOWN, withSlide(0, slide("a.jpg", 4000)))).toBe(false);
    expect(
      sameTimeline(
        SHOWN,
        withSlide(0, { ...WIPED, transitionToNext: { effect: "crossfade", durationMs: 1000 } }),
      ),
    ).toBe(false);
  });

  it("is false for another kind of slide", () => {
    expect(sameTimeline(SHOWN, withSlide(3, slide("d.jpg", 2000)))).toBe(false);
    expect(sameTimeline(SHOWN, withSlide(2, slide("c.jpg", 3000)))).toBe(false);
  });

  it("is false for another excerpt of a clip", () => {
    const video = { ...VIDEO, startMs: 500 };

    expect(sameTimeline(SHOWN, withSlide(2, { ...CLIP, video }))).toBe(false);
  });

  it("is false for other music", () => {
    expect(sameTimeline(SHOWN, show(SHOWN.slides, [{ ...TRACK, gain: 0.5 }]))).toBe(false);
    expect(sameTimeline(SHOWN, show(SHOWN.slides, [TRACK, TRACK]))).toBe(false);
    expect(sameTimeline(SHOWN, { formatVersion: 9, title: "July", slides: SHOWN.slides })).toBe(
      false,
    );
  });
});

describe("TimelineChangedError", () => {
  it.each([
    ["slide 1: durationMs", withSlide(1, { ...PAIR, durationMs: 1 })],
    ["slide 2: video", withSlide(2, { ...CLIP, video: { ...VIDEO, volume: 0 } })],
    ["slide 3: kind", withSlide(3, slide("d.jpg", 2000))],
    ["3 slides instead of 4", show([WIPED, PAIR, CLIP])],
    ["other music", show(SHOWN.slides, [])],
  ])("names the first difference: %s", (difference, next) => {
    const error = new TimelineChangedError(SHOWN, next);

    expect(error.name).toBe("TimelineChangedError");
    expect(error.message).toBe(
      `the slideshow handed to updateUpcoming has another timeline than the one shown: ${difference}`,
    );
  });
});
