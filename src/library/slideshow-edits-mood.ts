import { MOOD_PROFILES } from "../compose/mood-settings";
import { DEFAULT_SLIDESHOW_TRANSITION } from "./own-timing";
import { OWN_SECONDS_PICTURE_LENGTH } from "./picture-length";
import { checkSlideshowMood, type SlideshowMood } from "./slideshow-mood";
import type { StoredSlideshow } from "./stored-slideshow";

/** `undefined` is Custom; the single settings stay stored so Custom brings them back (ADR-0045). */
export function setSlideshowMood(
  slideshow: StoredSlideshow,
  mood: SlideshowMood | undefined,
): StoredSlideshow {
  const withoutMood: { -readonly [Key in keyof StoredSlideshow]: StoredSlideshow[Key] } = {
    ...slideshow,
  };
  delete withoutMood.mood;
  if (mood === undefined) {
    return withoutMood;
  }
  const checked = checkSlideshowMood(mood, `slideshow "${slideshow.id}"`);
  return { ...withoutMood, mood: checked };
}

/** Writes the mood's values into the single settings first, so an edit starts from what showed. */
export function leaveMood(slideshow: StoredSlideshow): StoredSlideshow {
  if (slideshow.mood === undefined) {
    return slideshow;
  }
  const profile = MOOD_PROFILES[slideshow.mood];
  const left: { -readonly [Key in keyof StoredSlideshow]: StoredSlideshow[Key] } = {
    ...slideshow,
    pictureLength: OWN_SECONDS_PICTURE_LENGTH,
    secondsPerPicture: profile.targetSeconds,
    motion: profile.motion,
  };
  delete left.mood;
  if (profile.transition === DEFAULT_SLIDESHOW_TRANSITION) {
    delete left.transition;
  } else {
    left.transition = profile.transition;
  }
  return left;
}

/** The mood and the settings that leaving it changed as in `before`; everything else stays. */
export function returnToMood(slideshow: StoredSlideshow, before: StoredSlideshow): StoredSlideshow {
  const { mood, pictureLength, secondsPerPicture, motion, transition } = before;
  const others: { -readonly [Key in keyof StoredSlideshow]: StoredSlideshow[Key] } = {
    ...slideshow,
  };
  delete others.mood;
  delete others.pictureLength;
  delete others.motion;
  delete others.transition;
  return {
    ...others,
    secondsPerPicture,
    ...(mood === undefined ? {} : { mood }),
    ...(pictureLength === undefined ? {} : { pictureLength }),
    ...(motion === undefined ? {} : { motion }),
    ...(transition === undefined ? {} : { transition }),
  };
}
