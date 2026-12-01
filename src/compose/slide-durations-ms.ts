import { MIN_SECONDS_PER_PICTURE, type StoredPicture } from "../library/stored-slideshow";
import { MILLISECONDS_PER_SECOND } from "../player/slideshow";
import { cutAtLifts } from "./energy/cut-at-lifts";
import { paceByEnergy } from "./energy/pace-by-energy";
import type { PlaylistEnergy } from "./energy/playlist-energy";
import type { InsertedTime } from "./inserted-time";
import { shareByWeightMs } from "./share-by-weight";
import { snapToBeats } from "./snap-to-beats";

/** A slide's floor, shared with `filled-length.ts`'s fit decision. */
export const MIN_SLIDE_DURATION_MS = MIN_SECONDS_PER_PICTURE * MILLISECONDS_PER_SECOND;

/** A single picture's weight, also `filled-length.ts`'s default for one without it. */
export const DEFAULT_WEIGHT = 1;

/** A composed portrait pair counts as `PAIR_WEIGHT` slides (ADR-0028). */
export interface TimedPicture extends Pick<StoredPicture, "durationMs"> {
  /** Absent: 1, a single picture's weight. */
  readonly weight?: number;
}

/** Fill or fixed shares, paced by energy, cut at lifts, then snapped to beats (ADR-0008, -0046). */
export function slideDurationsMs(
  pictures: readonly TimedPicture[],
  /** The length the pictures fill or fit (`picturesFillMs`); absent: they last their seconds. */
  filledMs: number | undefined,
  secondsPerPicture: number,
  /** The beats to change on, in ms of the playlist (`playlistBeatsMs`); absent: none. */
  beatsMs?: readonly number[],
  /** The playlist's energy and lifts (`playlistEnergy`); absent: the usual durations stand. */
  energy?: PlaylistEnergy,
  inserted?: InsertedTime,
): number[] {
  if (pictures.length < 1) {
    throw new RangeError(`pictures: expected at least 1, got ${pictures.length}`);
  }
  const automaticWeights = pictures
    .filter((picture) => picture.durationMs === undefined)
    .map((picture) => picture.weight ?? DEFAULT_WEIGHT);
  const automaticMs =
    filledMs === undefined
      ? automaticWeights.map((weight) => secondsPerPicture * MILLISECONDS_PER_SECOND * weight)
      : evenSplitMs(automaticWeights, filledMs - ownTotalMs(pictures));
  let nextAutomatic = 0;
  // automaticMs holds exactly one entry per picture without a chosen duration.
  const usualMs = pictures.map(
    (picture) => picture.durationMs ?? (automaticMs[nextAutomatic++] as number),
  );
  const automatic = pictures.map((picture) => picture.durationMs === undefined);
  const durationsMs =
    energy === undefined
      ? usualMs
      : cutAtLifts(
          paceByEnergy(usualMs, automatic, energy, MIN_SLIDE_DURATION_MS, inserted),
          automatic,
          energy.liftsMs,
          MIN_SLIDE_DURATION_MS,
          inserted,
        );
  if (beatsMs === undefined) {
    return durationsMs;
  }
  // Filling the music does not pin the end when there is no automatic slide to fill it with.
  const endOnBeat = filledMs === undefined || automaticWeights.length === 0;
  return snapToBeats(durationsMs, automatic, beatsMs, MIN_SLIDE_DURATION_MS, endOnBeat, inserted);
}

/** The sum of the pictures' chosen durations, shared with `filled-length.ts`'s fit decision. */
export function ownTotalMs(pictures: readonly TimedPicture[]): number {
  return pictures.reduce((sum, picture) => sum + (picture.durationMs ?? 0), 0);
}

/** The unweighted minimum where a share would floor below it. */
function evenSplitMs(weights: readonly number[], restMs: number): number[] {
  if (weights.length === 0) {
    return [];
  }
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  const anyFloorsBelowMinimum = weights.some(
    (weight) => Math.floor((restMs * weight) / totalWeight) < MIN_SLIDE_DURATION_MS,
  );
  if (anyFloorsBelowMinimum) {
    return weights.map(() => MIN_SLIDE_DURATION_MS);
  }
  return shareByWeightMs(weights, restMs);
}
