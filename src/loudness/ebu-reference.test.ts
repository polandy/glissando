import { describe, expect, it } from "vitest";
import { excerptLoudnessLufs } from "./excerpt-loudness";
import { measureLoudness } from "./measure-loudness";
import { concatSegments, sineTone } from "./testing/synthetic-tones";

/** EBU Tech 3341 allows a meter ±0.1 LU on its integrated-loudness cases. */
const TOLERANCE_LU = 0.1;
const SAMPLE_RATE = 48_000;
const TONE_HZ = 1000;
const MS_PER_SECOND = 1000;

/** A stereo 1 kHz sine whose two identical channels sum to `lufs`. */
function stereoTone(lufs: number, seconds: number): readonly Float32Array[] {
  // Identical channels at amplitude A read 20·log10(A) LUFS (K-weighting is ~0 dB at 1 kHz).
  const tone = sineTone(TONE_HZ, 10 ** (lufs / 20), seconds * MS_PER_SECOND, SAMPLE_RATE);
  return [tone, tone];
}

function stereoSequence(...parts: readonly [lufs: number, seconds: number][]): Float32Array[] {
  const tones = parts.map(([lufs, seconds]) => stereoTone(lufs, seconds));
  return [0, 1].map((channel) =>
    concatSegments(...tones.map((tone) => tone[channel] as Float32Array)),
  );
}

function integratedLufs(channels: readonly Float32Array[]): number | null {
  const durationMs = ((channels[0] as Float32Array).length / SAMPLE_RATE) * MS_PER_SECOND;
  return excerptLoudnessLufs(measureLoudness(channels, SAMPLE_RATE), 0, durationMs);
}

describe("integrated loudness on cases after EBU Tech 3341", () => {
  it.each([-23, -33])("reads a stereo 1 kHz sine at %d LUFS as that level", (lufs) => {
    expect(integratedLufs(stereoSequence([lufs, 20]))).toBeCloseTo(lufs, 1);
  });

  it("relative-gates the quiet stretches around a loud one: -36, -23, -36", () => {
    const lufs = integratedLufs(stereoSequence([-36, 20], [-23, 60], [-36, 20])) as number;

    expect(Math.abs(lufs - -23)).toBeLessThanOrEqual(TOLERANCE_LU);
  });

  it("absolute-gates the near-silence around that case: -72, -36, -23, -36, -72", () => {
    const lufs = integratedLufs(
      stereoSequence([-72, 10], [-36, 10], [-23, 60], [-36, 10], [-72, 10]),
    ) as number;

    expect(Math.abs(lufs - -23)).toBeLessThanOrEqual(TOLERANCE_LU);
  });

  it("keeps a stretch within 10 LU of the loud one: -23 and -28 read as their energy mean", () => {
    const lufs = integratedLufs(stereoSequence([-23, 30], [-28, 30])) as number;
    const expected = 10 * Math.log10((10 ** -2.3 + 10 ** -2.8) / 2);

    expect(Math.abs(lufs - expected)).toBeLessThanOrEqual(TOLERANCE_LU);
  });
});
