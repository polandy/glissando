import { describe, expect, it } from "vitest";
import { detectBeats } from "./detect-beats";
import {
  clickTrack,
  drumlessBallad,
  drumPattern,
  type SyntheticTrack,
} from "./testing/synthetic-music";

/** The MIREX beat-tracking convention: a beat is found within ±70 ms of a labelled one. */
const MATCH_WINDOW_MS = 70;
/** MIREX tempo accuracy: within 4% of the labelled tempo. */
const TEMPO_TOLERANCE = 0.04;
const MIN_F_MEASURE = 0.95;
const MIN_TEMPO_ACCURACY = 1;
const SEED = 4_242;

interface LabelledTrack {
  readonly name: string;
  readonly bpm: number;
  readonly track: SyntheticTrack;
}

const LABELLED_SET: readonly LabelledTrack[] = [
  { name: "click 70", bpm: 70, track: clickTrack(30, 70) },
  { name: "click 100", bpm: 100, track: clickTrack(30, 100) },
  { name: "click 140", bpm: 140, track: clickTrack(30, 140) },
  { name: "drums 84", bpm: 84, track: drumPattern(30, 84, SEED) },
  { name: "drums 110", bpm: 110, track: drumPattern(30, 110, SEED + 1) },
  { name: "drums 128", bpm: 128, track: drumPattern(30, 128, SEED + 2) },
  { name: "ballad 66", bpm: 66, track: drumlessBallad(40, 66) },
  { name: "ballad 80", bpm: 80, track: drumlessBallad(40, 80) },
];

/** Beats counted once each: every labelled beat claims its nearest unclaimed found beat. */
function matchCount(foundMs: readonly number[], labelledMs: readonly number[]): number {
  const unclaimed = [...foundMs];
  let matched = 0;
  for (const labelled of labelledMs) {
    const index = unclaimed.findIndex((found) => Math.abs(found - labelled) <= MATCH_WINDOW_MS);
    if (index >= 0) {
      unclaimed.splice(index, 1);
      matched += 1;
    }
  }
  return matched;
}

function fMeasure(foundMs: readonly number[], labelledMs: readonly number[]): number {
  const matched = matchCount(foundMs, labelledMs);
  if (matched === 0) return 0;
  const precision = matched / foundMs.length;
  const recall = matched / labelledMs.length;
  return (2 * precision * recall) / (precision + recall);
}

describe("beat detection on a labelled set", () => {
  const results = LABELLED_SET.map(({ name, bpm, track }) => {
    const detected = detectBeats(track.samples, track.sampleRate);
    if (detected.kind !== "beats") {
      throw new Error(`${name}: expected beats, got ${detected.kind}`);
    }
    return {
      name,
      f: fMeasure(detected.beatsMs, track.beatsMs),
      tempoRight: Math.abs(detected.beatsPerMinute - bpm) <= bpm * TEMPO_TOLERANCE,
    };
  });

  it("scores every track with an F-measure of at least 0.95", () => {
    const poor = results.filter(({ f }) => f < MIN_F_MEASURE).map(({ name, f }) => `${name}: ${f}`);

    expect(poor).toEqual([]);
  });

  it("gets the tempo of every track within 4%", () => {
    const accuracy = results.filter(({ tempoRight }) => tempoRight).length / results.length;

    expect(accuracy).toBeGreaterThanOrEqual(MIN_TEMPO_ACCURACY);
  });
});
