import { dayRangeForCaptureRange } from "../compose/day-range-for-capture-range";
import { titleForCaptureRange } from "../compose/title-for-capture-range";
import { DEFAULT_CARD_FADE, DEFAULT_CARD_TINT, FALLBACK_CARD_SWATCH } from "./stored-card";
import type { StoredCard, StoredCardBackground, StoredSlideshow } from "./stored-slideshow";

/** Title is the slideshow's; the subtitle is the day range unless the title is still automatic. */
export function defaultOpeningCard(slideshow: StoredSlideshow, locale: string): StoredCard {
  const firstPicture = slideshow.pictures[0];
  if (firstPicture === undefined) {
    throw new RangeError(`slideshow "${slideshow.id}" has no pictures`);
  }
  const capturedAt = slideshow.pictures.map((picture) => picture.capturedAt);
  const automaticTitle = titleForCaptureRange(capturedAt, locale);
  const dayRange = dayRangeForCaptureRange(capturedAt, locale);
  const subtitle =
    slideshow.title === automaticTitle || slideshow.title === dayRange ? "" : dayRange;
  return {
    title: slideshow.title,
    subtitle,
    style: "modern",
    position: "centre",
    entrance: "rise",
    background: {
      kind: "picture",
      pictureId: firstPicture.id,
      fade: DEFAULT_CARD_FADE,
      tint: DEFAULT_CARD_TINT,
    },
    motion: true,
  };
}

/** An empty title with fade in, over the last picture. */
export function defaultClosingCard(slideshow: StoredSlideshow): StoredCard {
  const lastPicture = slideshow.pictures.at(-1);
  if (lastPicture === undefined) {
    throw new RangeError(`slideshow "${slideshow.id}" has no pictures`);
  }
  return {
    title: "",
    style: "modern",
    position: "centre",
    entrance: "rise",
    background: {
      kind: "picture",
      pictureId: lastPicture.id,
      fade: DEFAULT_CARD_FADE,
      tint: DEFAULT_CARD_TINT,
    },
    motion: true,
  };
}

/** A background picture that leaves moves to `fallbackPictureId`, or the swatch. */
export function cardWithoutPicture(
  card: StoredCard | undefined,
  removedPictureIds: ReadonlySet<string>,
  fallbackPictureId: string | undefined,
): StoredCard | undefined {
  if (card === undefined || card.background.kind !== "picture") {
    return card;
  }
  if (!removedPictureIds.has(card.background.pictureId)) {
    return card;
  }
  const background: StoredCardBackground =
    fallbackPictureId === undefined
      ? { kind: "colour", colour: FALLBACK_CARD_SWATCH }
      : {
          kind: "picture",
          pictureId: fallbackPictureId,
          fade: card.background.fade,
          tint: card.background.tint,
        };
  return { ...card, background };
}
