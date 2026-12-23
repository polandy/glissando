import { afterEach, describe, expect, it } from "vitest";
import { OPENED_PICTURE_SHOW } from "../player/testing/opened-pictures";
import type { Slideshow } from "../player/slideshow";
import { closePages, playable, playerTellingSlides } from "./testing/page-player-harness";

afterEach(closePages);

const UNEVEN_SLIDES: Slideshow = {
  ...OPENED_PICTURE_SHOW,
  slides: [4000, 5000, 3000].flatMap((durationMs) =>
    OPENED_PICTURE_SHOW.slides.map((slide) => ({ ...slide, durationMs })),
  ),
};

describe("createPagePlayer", () => {
  it("starts each picture where the slides before it end", async () => {
    const { player } = playerTellingSlides();

    player.show(await playable(UNEVEN_SLIDES));

    expect(player.pictureStarts).toEqual([0, 4, 9]);
  });
});
