import { isGroundSlide, type Slide } from "../../../player/slideshow";

/** A ground card owns none, nor a card over a picture playing elsewhere; a pair owns both. */
function picturesOwnedBySlide(
  slides: readonly Slide[],
  ids: readonly string[],
): readonly (readonly string[])[] {
  let next = 0;
  return slides.map((slide) => {
    if (isGroundSlide(slide) || slide.image.src !== ids[next]) return [];
    const owned = ids.slice(next, next + (slide.partner === undefined ? 1 : 2));
    next += owned.length;
    return owned;
  });
}

/** Its first own picture, so a card releases nothing early and a pair's partner stays held. */
export function picturePassedBySlide(
  slides: readonly Slide[],
  ids: readonly string[],
): readonly (string | null)[] {
  return picturesOwnedBySlide(slides, ids).map((owned) => owned[0] ?? null);
}

/** The index of the slide that plays `id` in its own place, -1 for none. */
export function slideOfPicture(
  slides: readonly Slide[],
  ids: readonly string[],
  id: string,
): number {
  return picturesOwnedBySlide(slides, ids).findIndex((owned) => owned.includes(id));
}
