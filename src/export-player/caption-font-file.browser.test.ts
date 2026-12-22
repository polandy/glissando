import { afterEach, describe, expect, it } from "vitest";
import captionFontUrl from "../../assets/fonts/instrumentsans-latin-wght400-600.woff2?url";
import { CAPTION_FONT_FAMILY, CAPTION_FONT_WEIGHT } from "../player/caption-layout";
import { loadCaptionFontFile } from "./caption-font-file";

const CAPTION_FONT = `${CAPTION_FONT_WEIGHT} 100px ${CAPTION_FONT_FAMILY}`;

const cleanUps: (() => void)[] = [];

afterEach(() => {
  for (const cleanUp of cleanUps.splice(0)) cleanUp();
});

/** The width of a caption drawn now: the fallback font's differs from the caption font's. */
function drawnCaptionWidth(): number {
  const context = document.createElement("canvas").getContext("2d");
  if (context === null) throw new Error("no 2D canvas in this browser");
  context.font = CAPTION_FONT;
  return context.measureText("Morning at the harbour").width;
}

describe("the caption font from a file", () => {
  it("makes the caption font available at the weight captions are drawn in", async () => {
    const fallbackWidth = drawnCaptionWidth();

    cleanUps.push(await loadCaptionFontFile(captionFontUrl));

    expect(document.fonts.check(CAPTION_FONT)).toBe(true);
    expect([...document.fonts].map((face) => face.weight)).toEqual(["400 600"]);
    expect(drawnCaptionWidth()).not.toBe(fallbackWidth);
  });

  it("takes the font out again", async () => {
    const fallbackWidth = drawnCaptionWidth();
    const removeFont = await loadCaptionFontFile(captionFontUrl);
    expect(document.fonts.size).toBe(1);

    removeFont();

    expect(document.fonts.size).toBe(0);
    expect(drawnCaptionWidth()).toBe(fallbackWidth);
  });

  it("rejects for a file that is no font and adds nothing", async () => {
    const textUrl = URL.createObjectURL(new Blob(["no font"], { type: "text/plain" }));
    cleanUps.push(() => {
      URL.revokeObjectURL(textUrl);
    });

    await expect(loadCaptionFontFile(textUrl)).rejects.toBeInstanceOf(DOMException);

    expect(document.fonts.size).toBe(0);
  });
});
