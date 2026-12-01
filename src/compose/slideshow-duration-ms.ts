import type { PlaylistEnergy } from "./energy/playlist-energy";
import type { StoredSlideshow } from "../library/stored-slideshow";
import { picturesFillMs } from "./filled-length";
import { slideshowTargetSecondsPerPicture } from "./mood-settings";
import { NO_SONG_BEATS, playlistMs, type SongBeats } from "./playlist";
import { slideDurationsMs } from "./slide-durations-ms";
import { slideUnits, timedUnit } from "./slide-units";

/** Display only; energy pacing keeps the total (ADR-0046), and no beats paces by target seconds. */
export function slideshowDurationMs(
  stored: StoredSlideshow,
  beats: SongBeats = NO_SONG_BEATS,
  energy?: PlaylistEnergy,
): number {
  const units = slideUnits(stored.pictures, stored.portraitPictures);
  const timedPictures = units.map((unit) => timedUnit(stored.pictures, unit));
  const target = slideshowTargetSecondsPerPicture(stored, beats);
  const filledMs = picturesFillMs(playlistMs(stored), timedPictures, target, stored.repeatMusic);
  const durationsMs = slideDurationsMs(
    timedPictures,
    filledMs,
    target ?? stored.secondsPerPicture,
    undefined,
    energy,
  );
  return durationsMs.reduce((sum, durationMs) => sum + durationMs, 0);
}
