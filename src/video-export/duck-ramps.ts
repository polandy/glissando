import {
  duckFactorAt,
  VIDEO_DUCK_RAMP_DOWN_MS,
  VIDEO_DUCK_RAMP_UP_MS,
  type VideoSoundSpan,
} from "../player";
import type { GainPoint } from "./music-ramps";

/** Bends lie only at ramp boundaries, so ramps reproduce `duckFactorAt` exactly. */
export function duckGainRamps(
  spans: readonly VideoSoundSpan[],
  fromMs: number,
  toMs: number,
): readonly GainPoint[] {
  const bends = spans
    .flatMap(({ startMs, endMs }) => [
      startMs - VIDEO_DUCK_RAMP_DOWN_MS,
      startMs,
      endMs,
      endMs + VIDEO_DUCK_RAMP_UP_MS,
    ])
    .filter((timeMs) => timeMs > fromMs && timeMs < toMs);
  const times = [...new Set([...bends, toMs])].sort((left, right) => left - right);
  return [
    { atMs: 0, gain: duckFactorAt(fromMs, spans), kind: "set" },
    ...times.map((timeMs) => ({
      atMs: timeMs - fromMs,
      gain: duckFactorAt(timeMs, spans),
      kind: "ramp" as const,
    })),
  ];
}
