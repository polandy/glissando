import type { PictureLength } from "../library/picture-length";
import { MILLISECONDS_PER_SECOND } from "../player/slideshow";
import {
  DEFAULT_WEIGHT,
  MIN_SLIDE_DURATION_MS,
  ownTotalMs,
  type TimedPicture,
} from "./slide-durations-ms";

/** ⅔ keeps a mood recognisable where the floor alone would pace every mood alike (ADR-0047). */
const FIT_SHRINK_FACTOR = 2 / 3;

/** Fill mode: playlist ms; repeat, no playlist or a too-small squeeze: `undefined` (ADR-0047). */
export function picturesFillMs(
  playlistLengthMs: number | undefined,
  pictures: readonly TimedPicture[],
  targetSecondsPerPicture: number | undefined,
  repeatMusic: true | undefined,
): number | undefined {
  if (targetSecondsPerPicture === undefined) {
    return playlistLengthMs;
  }
  if (repeatMusic === true || playlistLengthMs === undefined) {
    return undefined;
  }
  const totalWeight = pictures
    .filter((picture) => picture.durationMs === undefined)
    .reduce((sum, picture) => sum + (picture.weight ?? DEFAULT_WEIGHT), 0);
  if (totalWeight === 0) {
    return undefined;
  }
  const targetMs = targetSecondsPerPicture * MILLISECONDS_PER_SECOND;
  const ownMs = ownTotalMs(pictures);
  const outlastsAtTarget = ownMs + totalWeight * targetMs > playlistLengthMs;
  if (!outlastsAtTarget) {
    return undefined;
  }
  const shareMs = (playlistLengthMs - ownMs) / totalWeight;
  const floorMs = Math.max(MIN_SLIDE_DURATION_MS, FIT_SHRINK_FACTOR * targetMs);
  return shareMs >= floorMs ? playlistLengthMs : undefined;
}

/** Absent in fill mode. */
export function targetSecondsPerPicture(
  pictureLength: PictureLength | undefined,
  secondsPerPicture: number,
  moodSecondsPerPicture?: number,
): number | undefined {
  if (moodSecondsPerPicture !== undefined) {
    return moodSecondsPerPicture;
  }
  return pictureLength === undefined ? undefined : secondsPerPicture;
}
