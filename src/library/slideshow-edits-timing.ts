import {
  checkPictureLength,
  OWN_SECONDS_PICTURE_LENGTH,
  type PictureLength,
} from "./picture-length";
import { leaveMood } from "./slideshow-edits-mood";
import { checkSlideshowMotion, type SlideshowMotion } from "./slideshow-motion";
import {
  MAX_SECONDS_PER_PICTURE,
  MIN_SECONDS_PER_PICTURE,
  SECONDS_PER_PICTURE_STEP,
  type StoredSlideshow,
} from "./stored-slideshow";

/** `undefined` makes pictures fill the music again; leaves a mood first (ADR-0045). */
export function setPictureLength(
  slideshow: StoredSlideshow,
  pictureLength: PictureLength | undefined,
): StoredSlideshow {
  const filling: { -readonly [Key in keyof StoredSlideshow]: StoredSlideshow[Key] } = {
    ...leaveMood(slideshow),
  };
  delete filling.pictureLength;
  return pictureLength === undefined
    ? filling
    : {
        ...filling,
        pictureLength: checkPictureLength(pictureLength, `slideshow "${slideshow.id}"`),
      };
}

/** Half-second steps from 2 to 15 s; leaves a mood first (ADR-0045). */
export function setSecondsPerPicture(slideshow: StoredSlideshow, seconds: number): StoredSlideshow {
  const onStep = Number.isInteger(seconds / SECONDS_PER_PICTURE_STEP);
  if (!onStep || seconds < MIN_SECONDS_PER_PICTURE || seconds > MAX_SECONDS_PER_PICTURE) {
    throw new RangeError(
      `slideshow "${slideshow.id}" secondsPerPicture: expected ${MIN_SECONDS_PER_PICTURE} to ${MAX_SECONDS_PER_PICTURE} in steps of ${SECONDS_PER_PICTURE_STEP}, got ${seconds}`,
    );
  }
  return { ...leaveMood(slideshow), secondsPerPicture: seconds };
}

/** The pictures last `seconds` each, also with music, in one edit; leaves a mood first. */
export function setOwnSecondsPerPicture(
  slideshow: StoredSlideshow,
  seconds: number,
): StoredSlideshow {
  return { ...setSecondsPerPicture(slideshow, seconds), pictureLength: OWN_SECONDS_PICTURE_LENGTH };
}

/** `undefined` makes the motion automatic again; leaves a mood first (ADR-0045). */
export function setSlideshowMotion(
  slideshow: StoredSlideshow,
  motion: SlideshowMotion | undefined,
): StoredSlideshow {
  const automatic: { -readonly [Key in keyof StoredSlideshow]: StoredSlideshow[Key] } = {
    ...leaveMood(slideshow),
  };
  delete automatic.motion;
  return motion === undefined
    ? automatic
    : { ...automatic, motion: checkSlideshowMotion(motion, `slideshow "${slideshow.id}"`) };
}
