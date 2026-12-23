import { describe, expect, it } from "vitest";
import { cardFontFilesOf } from "../player/card-fonts";
import {
  SLIDESHOW_FORMAT_VERSION,
  type CardStyle,
  type Slide,
  type Slideshow,
} from "../player/slideshow";
import {
  EMBED_CARD_STYLES,
  EMBED_FONT_FILES,
  embedFontFilesFor,
  embedFontUrl,
} from "./embed-fonts";

const CAPTION_FONT_PATH = "assets/fonts/instrumentsans-latin-wght400-600.woff2";
const TITLE_FONT_PATH = "assets/fonts/bricolagegrotesque-latin-wght700.woff2";

const PICTURE_SLIDE: Slide = {
  image: { src: "p0", capturedAt: "2026-07-01T10:00:00Z" },
  durationMs: 4000,
  kenBurns: {
    from: { zoom: 1, centerX: 0.5, centerY: 0.5 },
    to: { zoom: 1.1, centerX: 0.5, centerY: 0.5 },
    easing: "linear",
  },
};

function cardSlide(style: CardStyle): Slide {
  return {
    ground: "#000000",
    durationMs: 4000,
    card: { title: "Rome", style, position: "centre", ink: "light", entrance: "rise" },
  };
}

function slideshowOf(slide: Slide): Slideshow {
  return { formatVersion: SLIDESHOW_FORMAT_VERSION, title: "Rome", slides: [slide] };
}

function pathsFor(shown: Slideshow): string[] {
  return embedFontFilesFor(shown).map((file) => file.assetPath);
}

describe("the font files the embed ships", () => {
  it("ships the caption font and Bricolage Grotesque, nothing else", () => {
    expect(EMBED_FONT_FILES.map((file) => file.assetPath)).toEqual([
      CAPTION_FONT_PATH,
      TITLE_FONT_PATH,
    ]);
  });

  it("covers every file a title and a subtitle need in each style the embed composes", () => {
    expect(EMBED_CARD_STYLES).toEqual(["modern", "quiet"]);
    for (const style of EMBED_CARD_STYLES) {
      const needed = cardFontFilesOf([{ style, subtitle: "By the sea" }]);
      expect(EMBED_FONT_FILES).toEqual(expect.arrayContaining([...needed]));
    }
  });
});

describe("the font files a slideshow loads", () => {
  it("loads only the caption font for a slideshow without a card", () => {
    expect(pathsFor(slideshowOf(PICTURE_SLIDE))).toEqual([CAPTION_FONT_PATH]);
  });

  it("adds the title font for a slideshow with a modern card", () => {
    expect(pathsFor(slideshowOf(cardSlide("modern")))).toEqual([
      CAPTION_FONT_PATH,
      TITLE_FONT_PATH,
    ]);
  });

  it("refuses a slideshow with a card whose font is not shipped", () => {
    expect(() => embedFontFilesFor(slideshowOf(cardSlide("classic")))).toThrow(
      'the embed ships no font file for "Instrument Serif"; compose cards only in EMBED_CARD_STYLES',
    );
  });
});

describe("embedFontUrl", () => {
  it("names a font's file under the host's base URL", () => {
    const urls = EMBED_FONT_FILES.map((file) =>
      embedFontUrl(file, "https://cloud.example/apps/photos/glissando/"),
    );

    expect(urls).toEqual([
      "https://cloud.example/apps/photos/glissando/instrumentsans-latin-wght400-600.woff2",
      "https://cloud.example/apps/photos/glissando/bricolagegrotesque-latin-wght700.woff2",
    ]);
  });

  it.each(["/apps/photos/glissando/", "https://cloud.example/apps/photos/glissando"])(
    "refuses the base URL %s, which is not absolute or does not end in a slash",
    (assetBaseUrl) => {
      for (const file of EMBED_FONT_FILES) {
        expect(() => embedFontUrl(file, assetBaseUrl)).toThrow(
          `assetBaseUrl is "${assetBaseUrl}"; give an absolute URL that ends in "/"`,
        );
      }
    },
  );
});
