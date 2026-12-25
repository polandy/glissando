import {
  playlistBeatsMs,
  playlistMs,
  slideshowSlideDurations,
  type SongBeats,
} from "../../../compose";
import { slideshowTargetSecondsPerPicture } from "../../../compose/mood-settings";
import { setOwnSecondsPerPicture } from "../../../library/slideshow-edits-timing";
import type { SlideshowMood } from "../../../library/slideshow-mood";
import {
  MAX_SECONDS_PER_PICTURE,
  MIN_SECONDS_PER_PICTURE,
  SECONDS_PER_PICTURE_STEP,
  type StoredSlideshow,
} from "../../../library/stored-slideshow";
import { MILLISECONDS_PER_SECOND } from "../../../player";
import { pictureFit, sum } from "../../music-editor/picture-fit";
import {
  pictureLengthNotice,
  type PictureLengthNotice,
} from "../../music-editor/picture-length-notice";
import { picturePace } from "./mood-text";

/** The slideshow as the Mood sheet shows it: while the slider moves, as its release will store it. */
export interface ShownLength {
  readonly stored: StoredSlideshow;
  /** The shown mood; none while the slider moves, as its release leaves the mood. */
  readonly mood: SlideshowMood | undefined;
}

/** `draftSeconds` is the step under the moving thumb; `null` once released. */
export function shownLength(
  stored: StoredSlideshow,
  mood: SlideshowMood | undefined,
  draftSeconds: number | null,
): ShownLength {
  return draftSeconds === null
    ? { stored, mood }
    : { stored: setOwnSecondsPerPicture(stored, draftSeconds), mood: undefined };
}

/** What the Mood sheet's picture-length section states (MOOD.md). */
export interface MoodPictureLength {
  /** What an automatic picture shows, the length the sentence names. */
  readonly inForceMs: number;
  /** The stored seconds while the pictures have their own; else the step nearest to `inForceMs`. */
  readonly thumbSeconds: number;
  /** The seconds "About … each" names: the mood's, or the slideshow's own, also while filling. */
  readonly chosenSeconds: number;
  /** The pictures last their own seconds; otherwise they fill the music. */
  readonly ownSeconds: boolean;
  /** The composed length, beats included. */
  readonly slideshowMs: number;
  /** How the music meets the pictures; `null` without music. */
  readonly notice: PictureLengthNotice | null;
}

export function moodPictureLength(
  { stored, mood }: ShownLength,
  beats: SongBeats,
): MoodPictureLength {
  const shown: { -readonly [Key in keyof StoredSlideshow]: StoredSlideshow[Key] } = { ...stored };
  delete shown.mood;
  if (mood !== undefined) {
    shown.mood = mood;
  }
  const inForceMs = picturePace(stored, mood, beats).perPictureMs;
  // The sheet opens without pictures too (its preview left out); then nothing plays.
  const { durationsMs, picturesFit } =
    shown.pictures.length === 0
      ? { durationsMs: [], picturesFit: false }
      : slideshowSlideDurations(shown, beats, playlistBeatsMs(shown, beats));
  const slideshowMs = sum(durationsMs);
  const musicMs = playlistMs(shown);
  const target = slideshowTargetSecondsPerPicture(shown, beats);
  const repeatMusic = shown.repeatMusic === true;
  const notice =
    musicMs === undefined
      ? null
      : pictureLengthNotice({
          slideshowMs,
          playlistMs: musicMs,
          repeatMusic,
          ...(repeatMusic
            ? {}
            : pictureFit(
                shown,
                durationsMs,
                musicMs,
                picturesFit,
                mood === undefined ? undefined : target,
              )),
        });
  const ownStoredSeconds = mood === undefined && shown.pictureLength !== undefined;
  return {
    inForceMs,
    thumbSeconds: nearestStep(
      ownStoredSeconds ? shown.secondsPerPicture : inForceMs / MILLISECONDS_PER_SECOND,
    ),
    chosenSeconds: target ?? shown.secondsPerPicture,
    ownSeconds: mood !== undefined || shown.pictureLength !== undefined,
    slideshowMs,
    notice,
  };
}

function nearestStep(seconds: number): number {
  const step = Math.round(seconds / SECONDS_PER_PICTURE_STEP) * SECONDS_PER_PICTURE_STEP;
  return Math.min(MAX_SECONDS_PER_PICTURE, Math.max(MIN_SECONDS_PER_PICTURE, step));
}
