/** The most whole beats fitting `usualMs`, so it starts on a beat; else `usualMs` (ADR-0021). */
export function beatTransitionDurationMs(
  slideEndMs: number,
  usualMs: number,
  beatsMs: readonly number[],
): number {
  const endBeat = beatsMs.indexOf(slideEndMs);
  if (endBeat < 0) {
    return usualMs;
  }
  let durationMs = usualMs;
  for (let startBeat = endBeat - 1; startBeat >= 0; startBeat -= 1) {
    const beatsLongMs = slideEndMs - (beatsMs[startBeat] as number);
    if (beatsLongMs > usualMs) {
      break;
    }
    durationMs = beatsLongMs;
  }
  return durationMs;
}
