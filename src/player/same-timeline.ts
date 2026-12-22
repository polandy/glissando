import { isGroundSlide, type PictureSlide, type Slide, type Slideshow } from "./slideshow";

export class TimelineChangedError extends Error {
  constructor(shown: Slideshow, next: Slideshow) {
    super(
      `the slideshow handed to updateUpcoming has another timeline than the one shown: ${firstDifference(shown, next) ?? "no difference"}`,
    );
    this.name = "TimelineChangedError";
  }
}

/** True when both play the same media at the same times; motion, captions and cards may differ. */
export function sameTimeline(shown: Slideshow, next: Slideshow): boolean {
  return firstDifference(shown, next) === undefined;
}

function firstDifference(shown: Slideshow, next: Slideshow): string | undefined {
  if (shown.slides.length !== next.slides.length) {
    return `${next.slides.length} slides instead of ${shown.slides.length}`;
  }
  for (const [index, slide] of shown.slides.entries()) {
    const counterpart = next.slides[index] as Slide; // cast: both have the same number of slides
    const field = differingField(slide, counterpart);
    if (field !== undefined) {
      return `slide ${index}: ${field}`;
    }
  }
  return sameMusic(shown.music, next.music) ? undefined : "other music";
}

/** Per field of a slide on the timeline, in the order they are checked. */
const SAME_FIELD: Readonly<Record<string, (shown: Slide, next: Slide) => boolean>> = {
  kind: (shown, next) =>
    isGroundSlide(shown) === isGroundSlide(next) &&
    (pictured(shown)?.video === undefined) === (pictured(next)?.video === undefined),
  durationMs: (shown, next) => shown.durationMs === next.durationMs,
  transitionToNext: (shown, next) => sameValues(shown.transitionToNext, next.transitionToNext),
  "image.src": (shown, next) => pictured(shown)?.image.src === pictured(next)?.image.src,
  "partner.image.src": (shown, next) =>
    pictured(shown)?.partner?.image.src === pictured(next)?.partner?.image.src,
  video: (shown, next) => sameValues(pictured(shown)?.video, pictured(next)?.video),
};

function differingField(shown: Slide, next: Slide): string | undefined {
  return Object.keys(SAME_FIELD).find((field) => SAME_FIELD[field]?.(shown, next) === false);
}

function pictured(slide: Slide): PictureSlide | undefined {
  return isGroundSlide(slide) ? undefined : slide;
}

function sameMusic(shown: Slideshow["music"], next: Slideshow["music"]): boolean {
  if (shown === undefined || next === undefined) {
    return shown === next;
  }
  return (
    shown.length === next.length && shown.every((track, index) => sameValues(track, next[index]))
  );
}

/** Compares every field, so one added to the format later counts too; fields must be primitives. */
function sameValues(shown: object | undefined, next: object | undefined): boolean {
  if (shown === undefined || next === undefined) {
    return shown === next;
  }
  const shownValues: readonly [string, unknown][] = Object.entries(shown);
  const nextValues = new Map<string, unknown>(Object.entries(next));
  return (
    shownValues.length === nextValues.size &&
    shownValues.every(([field, value]) => nextValues.get(field) === value)
  );
}
