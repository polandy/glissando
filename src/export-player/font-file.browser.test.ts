import { afterEach, describe, expect, it } from "vitest";
import titleFontUrl from "../../assets/fonts/bricolagegrotesque-latin-wght700.woff2?url";
import captionFontUrl from "../../assets/fonts/instrumentsans-latin-wght400-600.woff2?url";
import type { CardFontFile } from "../player/card-fonts";
import { CAPTION_FONT_FAMILY, CAPTION_FONT_WEIGHT } from "../player/caption-layout";
import { EMBED_FONT_FILES } from "./embed-fonts";
import { loadFontFile } from "./font-file";

const DRAWN_CAPTION_FONT = `${CAPTION_FONT_WEIGHT} 100px ${CAPTION_FONT_FAMILY}`;
const CAPTION_FONT = '600 16px "Instrument Sans"';
const TITLE_FONT = '700 16px "Bricolage Grotesque"';

const cleanUps: (() => void)[] = [];

afterEach(() => {
  for (const cleanUp of cleanUps.splice(0)) cleanUp();
});

function shippedFont(family: string): CardFontFile {
  const file = EMBED_FONT_FILES.find((candidate) => candidate.family === family);
  if (file === undefined) throw new Error(`the embed ships no font "${family}"`);
  return file;
}

/** `fonts.check` answers true for a family nobody declared; the faces `load` finds do not lie. */
async function availableFaces(font: string): Promise<number> {
  return (await document.fonts.load(font)).length;
}

/** The width of a caption drawn now: the fallback font's differs from the caption font's. */
function drawnCaptionWidth(): number {
  const context = document.createElement("canvas").getContext("2d");
  if (context === null) throw new Error("no 2D canvas in this browser");
  context.font = DRAWN_CAPTION_FONT;
  return context.measureText("Morning at the harbour").width;
}

describe("a font from a file", () => {
  it("makes the caption font available at the weight captions are drawn in", async () => {
    const fallbackWidth = drawnCaptionWidth();

    cleanUps.push(await loadFontFile(shippedFont("Instrument Sans"), captionFontUrl));

    expect(await availableFaces(CAPTION_FONT)).toBe(1);
    expect([...document.fonts].map((face) => face.weight)).toEqual(["400 600"]);
    expect(drawnCaptionWidth()).not.toBe(fallbackWidth);
  });

  it("makes the title card's font available", async () => {
    const removeFont = await loadFontFile(shippedFont("Bricolage Grotesque"), titleFontUrl);
    cleanUps.push(removeFont);
    expect(await availableFaces(TITLE_FONT)).toBe(1);

    removeFont();

    expect(await availableFaces(TITLE_FONT)).toBe(0);
  });

  it("declares the font in the style its file is drawn in", async () => {
    const italic = { ...shippedFont("Instrument Sans"), style: "italic" } as const;

    cleanUps.push(await loadFontFile(italic, captionFontUrl));

    expect([...document.fonts].map((face) => face.style)).toEqual(["italic"]);
  });

  it("takes the font out again", async () => {
    const fallbackWidth = drawnCaptionWidth();
    const removeFont = await loadFontFile(shippedFont("Instrument Sans"), captionFontUrl);
    cleanUps.push(removeFont);
    expect(await availableFaces(CAPTION_FONT)).toBe(1);

    removeFont();

    expect(await availableFaces(CAPTION_FONT)).toBe(0);
    expect(drawnCaptionWidth()).toBe(fallbackWidth);
  });

  it("rejects for a file that is no font and adds nothing", async () => {
    const textUrl = URL.createObjectURL(new Blob(["no font"], { type: "text/plain" }));
    cleanUps.push(() => {
      URL.revokeObjectURL(textUrl);
    });

    await expect(loadFontFile(shippedFont("Instrument Sans"), textUrl)).rejects.toBeInstanceOf(
      DOMException,
    );

    expect(await availableFaces(CAPTION_FONT)).toBe(0);
    expect(document.fonts.size).toBe(0);
  });
});
