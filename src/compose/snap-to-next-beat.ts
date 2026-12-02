/** Own file so `opening-lead.ts` avoids `snap-to-beats.ts`'s `InsertedTime` dependency. */
export function snapToNextBeat(beatsMs: readonly number[] | undefined, minMs: number): number {
  const next = beatsMs?.find((beatMs) => beatMs >= minMs);
  return next ?? minMs;
}
