/** Grades every picture and video layer alike in every renderer (ADR-0044). */
export const SLIDESHOW_LOOKS = [
  "none",
  "warm",
  "cool",
  "vivid",
  "film",
  "black-and-white",
  "faded",
] as const;
export type SlideshowLook = (typeof SLIDESHOW_LOOKS)[number];

export const DEFAULT_SLIDESHOW_LOOK = "none" as const;

/** "none" is never written to the player JSON. */
export type GradedSlideshowLook = Exclude<SlideshowLook, typeof DEFAULT_SLIDESHOW_LOOK>;

/** Every look but the identity, in the sheet's order. */
export const GRADED_SLIDESHOW_LOOKS: readonly GradedSlideshowLook[] = SLIDESHOW_LOOKS.filter(
  (look): look is GradedSlideshowLook => look !== DEFAULT_SLIDESHOW_LOOK,
);

/** True for a look a renderer must actually grade for; false only for "none". */
export function isGradedLook(look: SlideshowLook): look is GradedSlideshowLook {
  return look !== DEFAULT_SLIDESHOW_LOOK;
}
