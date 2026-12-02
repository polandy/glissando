import { DEFAULT_CARD_FADE } from "../../../../library/stored-card";
import { inkFor } from "../../../../player/card-palette";
import type { Card } from "../../../../player/slideshow";
import type { SlideshowChapter } from "../../../../compose/chapters-of-slideshow";
import type { PictureTile } from "../../view-models";

/** A chapter card as the player draws it (`TRIP_CHAPTERS.md`), from its tile's veil colour. */

export interface ChapterPreviewFace {
  readonly card: Card;
  readonly pictureUrl: string;
}

/** The sheet opens only for a chapter the strip shows, so its anchor is among `pictures`. */
export function chapterPreviewFace(
  chapter: SlideshowChapter,
  pictures: readonly PictureTile[],
): ChapterPreviewFace {
  const picture = pictures.find((candidate) => candidate.id === chapter.anchorPictureId);
  if (picture === undefined) {
    throw new Error(`chapter anchors picture "${chapter.anchorPictureId}", not one of the strip's`);
  }
  const veilColour = picture.colours.veil;
  const card: Card = {
    title: chapter.title,
    subtitle: chapter.subtitle,
    style: "quiet",
    position: "bottom-left",
    ink: inkFor(veilColour),
    entrance: "slow-fade",
    veil: { amount: DEFAULT_CARD_FADE / 100, tint: veilColour },
  };
  return { card, pictureUrl: picture.thumbnailUrl };
}
