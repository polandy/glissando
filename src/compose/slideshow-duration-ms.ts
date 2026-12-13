import type { PlaylistEnergy } from "./energy/playlist-energy";
import type { StoredSlideshow } from "../library/stored-slideshow";
import { picturesFillMs } from "./filled-length";
import { slideshowTargetSecondsPerPicture } from "./mood-settings";
import { NO_SONG_BEATS, playlistMs, type SongBeats } from "./playlist";
import { slideDurationsMs } from "./slide-durations-ms";
import { slideUnits, timedUnit } from "./slide-units";

/** How long each slide plays, one entry per slide (a pair counts as one), and whether the automatic pictures fill the excerpt. */
export interface SlideshowSlideDurations {
  readonly durationsMs: readonly number[];
  readonly picturesFit: boolean;
}

/** Display only, not an export's real length; `beatsMs` places changes on beats, energy pacing keeps the total (ADR-0046). */
export function slideshowSlideDurations(
  stored: StoredSlideshow,
  beats: SongBeats = NO_SONG_BEATS,
  beatsMs?: readonly number[],
  energy?: PlaylistEnergy,
): SlideshowSlideDurations {
  const units = slideUnits(stored.pictures, stored.portraitPictures);
  const timedPictures = units.map((unit) => timedUnit(stored.pictures, unit));
  const target = slideshowTargetSecondsPerPicture(stored, beats);
  const filledMs = picturesFillMs(playlistMs(stored), timedPictures, target, stored.repeatMusic);
  const durationsMs = slideDurationsMs(
    timedPictures,
    filledMs,
    target ?? stored.secondsPerPicture,
    beatsMs,
    energy,
  );
  return { durationsMs, picturesFit: filledMs !== undefined };
}

/** Display only, not an export's real length; energy pacing keeps the total (ADR-0046). */
export function slideshowDurationMs(
  stored: StoredSlideshow,
  beats: SongBeats = NO_SONG_BEATS,
  energy?: PlaylistEnergy,
): number {
  return slideshowSlideDurations(stored, beats, undefined, energy).durationsMs.reduce(
    (sum, durationMs) => sum + durationMs,
    0,
  );
}
