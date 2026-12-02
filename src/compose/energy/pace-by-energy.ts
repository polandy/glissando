import type { InsertedTime } from "../inserted-time";
import { shareByWeightWithMinimumMs } from "../share-by-weight";
import type { PlaylistEnergy } from "./playlist-energy";
import { spansOf, type SlideSpan } from "./slide-spans";

/** Fixed number of re-weighting passes (ADR-0046, "Pacing"). */
export const ENERGY_PASSES = 3;
/** How strongly a quiet or loud span stretches or compresses an automatic slide's weight. */
const ENERGY_SPREAD = 2;

/** A share under `minSlideMs` is raised, the rest re-shared; `inserted` is real time (ADR-0046). */
export function paceByEnergy(
  usualMs: readonly number[],
  automatic: readonly boolean[],
  energy: PlaylistEnergy,
  minSlideMs: number,
  inserted?: InsertedTime,
): number[] {
  const automaticTotalMs = usualMs.reduce(
    (sum, durationMs, index) => sum + (automatic[index] ? durationMs : 0),
    0,
  );
  let spans: readonly number[] = usualMs;
  for (let pass = 0; pass < ENERGY_PASSES; pass += 1) {
    const boundaries = spansOf(spans, inserted);
    const automaticWeights = usualMs
      .map((usual, index) => ({ usual, index }))
      .filter(({ index }) => automatic[index])
      .map(({ usual, index }) => weightOf(usual, boundaries[index] as SlideSpan, energy));
    const shares = shareByWeightWithMinimumMs(automaticWeights, automaticTotalMs, minSlideMs);
    if (shares === null) {
      return [...usualMs];
    }
    let nextShare = 0;
    spans = usualMs.map((usual, index) =>
      automatic[index] ? (shares[nextShare++] as number) : usual,
    );
  }
  return [...spans];
}

function weightOf(usualMs: number, span: SlideSpan, energy: PlaylistEnergy): number {
  return usualMs * ENERGY_SPREAD ** (1 - 2 * energy.meanEnergy(span.startMs, span.endMs));
}
