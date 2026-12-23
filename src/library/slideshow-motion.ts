/** Automatic is no entry: its absence from `StoredSlideshow.motion` means it (KEN_BURNS.md). */
export const SLIDESHOW_MOTIONS = ["gentle", "strong", "none"] as const;
export type SlideshowMotion = (typeof SLIDESHOW_MOTIONS)[number];

/** The field's name on a slideshow, in a `.glissando` file and in a server document. */
export const MOTION_KEY = "motion";

export class InvalidSlideshowMotionError extends Error {
  constructor(
    where: string,
    readonly actual: unknown,
  ) {
    super(
      `${where} motion: expected one of ${SLIDESHOW_MOTIONS.join(", ")}, got ${JSON.stringify(actual)}`,
    );
    this.name = "InvalidSlideshowMotionError";
  }
}

/** `value` as the slideshow's motion; throws `InvalidSlideshowMotionError` naming `where`. */
export function checkSlideshowMotion(value: unknown, where: string): SlideshowMotion {
  const motion = SLIDESHOW_MOTIONS.find((candidate) => candidate === value);
  if (motion === undefined) {
    throw new InvalidSlideshowMotionError(where, value);
  }
  return motion;
}
