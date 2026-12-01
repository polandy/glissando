import { LOUDNESS_HOP_MS, type MusicLoudness } from "../../loudness";
import { shortTermLoudnessLufs } from "./short-term-loudness";

/** A song with no measured energy, outside any song, or an "even" song: neither slower nor quicker. */
export const NEUTRAL_ENERGY = 0.5;

/** The percentile of a song's own short-term loudness that reads as fully quiet (energy 0). */
const ENERGY_QUIET_PERCENTILE = 10;
/** The percentile a lift's "after" window must reach (ADR-0046, "Lifts"). */
const LIFT_LEVEL_PERCENTILE = 50;
/** The percentile of a song's own short-term loudness that reads as fully loud (energy 1). */
const ENERGY_LOUD_PERCENTILE = 90;
/** Below this many LU between the quiet and loud percentiles, a song has no audible dynamics. */
const ENERGY_MIN_RANGE_LU = 2;

/** A song's own quiet, median and loud short-term loudness, in LUFS (ADR-0046, "Energy curve"). */
export interface SongEnergyRange {
  readonly quietLufs: number;
  readonly liftLevelLufs: number;
  readonly loudLufs: number;
}

/** Computed once per song since `songEnergyAt` is hot; `null` when flat (ADR-0046). */
export function songEnergyRange(
  loudness: MusicLoudness,
  excerptStartMs: number,
  excerptEndMs: number,
): SongEnergyRange | null {
  const samples: number[] = [];
  for (let atMs = excerptStartMs; atMs < excerptEndMs; atMs += LOUDNESS_HOP_MS) {
    samples.push(shortTermLoudnessLufs(loudness, atMs, excerptStartMs, excerptEndMs));
  }
  if (samples.length === 0) {
    samples.push(shortTermLoudnessLufs(loudness, excerptStartMs, excerptStartMs, excerptEndMs));
  }
  const quietLufs = percentileOf(samples, ENERGY_QUIET_PERCENTILE);
  const liftLevelLufs = percentileOf(samples, LIFT_LEVEL_PERCENTILE);
  const loudLufs = percentileOf(samples, ENERGY_LOUD_PERCENTILE);
  if (loudLufs - quietLufs < ENERGY_MIN_RANGE_LU) {
    return null;
  }
  return { quietLufs, liftLevelLufs, loudLufs };
}

/** `range` must not be flat; `playlistEnergy` reads a flat song as `NEUTRAL_ENERGY` beforehand. */
export function songEnergyAt(
  loudness: MusicLoudness,
  range: SongEnergyRange,
  atMs: number,
  excerptStartMs: number,
  excerptEndMs: number,
): number {
  const shortTermLufs = shortTermLoudnessLufs(loudness, atMs, excerptStartMs, excerptEndMs);
  const raw = (shortTermLufs - range.quietLufs) / (range.loudLufs - range.quietLufs);
  return Math.min(1, Math.max(0, raw));
}

/** The linearly interpolated `percentile` (0..100) of `values`, nearest-rank between neighbours. */
function percentileOf(values: readonly number[], percentile: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const rank = (percentile / 100) * (sorted.length - 1);
  const lowerIndex = Math.floor(rank);
  const upperIndex = Math.ceil(rank);
  const lower = sorted[lowerIndex] as number;
  const upper = sorted[upperIndex] as number;
  return lower + (upper - lower) * (rank - lowerIndex);
}
