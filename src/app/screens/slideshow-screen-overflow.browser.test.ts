import "../../styles/tokens.css";
import "../../styles/base.css";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { details, mountScreen, unmountScreen } from "./slideshow-screen-harness";

const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "phone", width: 390, height: 844 },
] as const;

afterEach(() => unmountScreen());

describe.each(VIEWPORTS)("the info panel at $name width", ({ width, height }) => {
  it("keeps the Music, Mood and Look tiles inside their box and shortens a long file name in the middle", async () => {
    await page.viewport(width, height);
    mountScreen(
      details(["a", "b", "c"], {
        songCount: 1,
        musicTitle: "sommerliedchen-am-see-2025-final-mix.wav",
        musicSeconds: 60,
      }),
    );

    const tiles = [...document.querySelectorAll<HTMLElement>(".tile")];
    expect(tiles.length).toBeGreaterThanOrEqual(3);
    for (const tile of tiles) {
      expect(tile.scrollWidth, tile.className).toBeLessThanOrEqual(tile.clientWidth);
      const visibleTexts = [...tile.querySelectorAll<HTMLElement>(".text, small")].filter(
        (text) => text.clientWidth > 1,
      );
      for (const text of visibleTexts) {
        expect(text.scrollWidth, text.textContent ?? "").toBeLessThanOrEqual(text.clientWidth);
      }
    }
    const music = document.querySelector(".tile.music .text");
    expect(music?.textContent).toContain("…");
    expect(music?.textContent?.endsWith("mix.wav")).toBe(true);
  });
});
