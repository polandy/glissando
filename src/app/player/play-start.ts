import type { Slideshow } from "../../player/slideshow";
import { slideBoundaries } from "../../player/slide-boundaries";
import { slideOfPicture } from "./prepare/slide-pictures";

/** Where a show opens: the slide, and its start on the time line in seconds. */
export interface PlayStart {
  readonly slide: number;
  readonly seconds: number;
}

export const FROM_THE_START: PlayStart = { slide: 0, seconds: 0 };

/** The start of the slide playing it (a pair's for either half); 0 for none or one not played. */
export function playStart(
  slideshow: Pick<Slideshow, "slides">,
  ids: readonly string[],
  pictureId: string | null,
): PlayStart {
  if (pictureId === null) return FROM_THE_START;
  const slide = slideOfPicture(slideshow.slides, ids, pictureId);
  const seconds = slideBoundaries(slideshow).starts[slide];
  return seconds === undefined ? FROM_THE_START : { slide, seconds };
}
