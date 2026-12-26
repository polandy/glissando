import "../../styles/tokens.css";
import "../../styles/base.css";
import { afterEach, describe, expect, it } from "vitest";
import { mountWithTranslator } from "../testing/mount-with-translator";
import SlideshowCard from "./SlideshowCard.svelte";

let destroy = () => {};
afterEach(() => destroy());

describe("SlideshowCard in a narrow cell", () => {
  it("keeps the cover and the facts inside the card, however wide the words are", () => {
    const { target, destroy: unmount } = mountWithTranslator(SlideshowCard, {
      slideshow: {
        id: "lake",
        title: "Sommer am See",
        coverUrls: [],
        pictureCount: 40,
        durationSeconds: 200,
        hasMusic: false,
        createdAt: "2025-11-02T12:00:00Z",
      },
      today: "2025-12-01T10:00:00Z",
      onOpen: () => {},
    });
    destroy = unmount;
    // Narrower than the longest word with its padding, so the words ask for more than the cell.
    target.style.width = "60px";

    const card = target.querySelector(".show");
    const parts = [...target.querySelectorAll(".cover, .meta")];
    expect(card?.getBoundingClientRect().width).toBe(60);
    expect(parts).toHaveLength(2);
    for (const part of parts) {
      expect(part.getBoundingClientRect().right, part.className).toBeLessThanOrEqual(
        card?.getBoundingClientRect().right ?? Number.NaN,
      );
    }
  });
});
