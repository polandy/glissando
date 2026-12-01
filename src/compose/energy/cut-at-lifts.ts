import type { InsertedTime } from "../inserted-time";
import { spansOf, type SlideSpan } from "./slide-spans";

/** Never an own boundary; a lift is skipped if a slide would drop below `minSlideMs` (ADR-0046). */
export function cutAtLifts(
  durationsMs: readonly number[],
  automatic: readonly boolean[],
  liftsMs: readonly number[],
  minSlideMs: number,
  inserted?: InsertedTime,
): number[] {
  let result = [...durationsMs];
  for (const liftMs of liftsMs) {
    result = cutAtLift(result, automatic, liftMs, minSlideMs, inserted);
  }
  return result;
}

function cutAtLift(
  durationsMs: readonly number[],
  automatic: readonly boolean[],
  liftMs: number,
  minSlideMs: number,
  inserted: InsertedTime | undefined,
): number[] {
  const spans = spansOf(durationsMs, inserted);
  const boundary = nearestBoundary(spans, automatic, liftMs);
  if (boundary === undefined) {
    return [...durationsMs];
  }
  const { index, span, nextSpan } = boundary;
  // Card or chapter time is backed out so the stored lengths stay nominal.
  const ownAtIndexMs = inserted?.ownMs[index] ?? 0;
  const insertedAtNextMs = (inserted?.beforeMs[index + 1] ?? 0) + (inserted?.ownMs[index + 1] ?? 0);
  const firstMs = liftMs - span.startMs - ownAtIndexMs;
  const secondMs = nextSpan.endMs - liftMs - insertedAtNextMs;
  if (firstMs < minSlideMs || secondMs < minSlideMs) {
    return [...durationsMs];
  }
  const result = [...durationsMs];
  result[index] = firstMs;
  result[index + 1] = secondMs;
  return result;
}

interface Boundary {
  readonly index: number;
  readonly span: SlideSpan;
  readonly nextSpan: SlideSpan;
}

/** The boundary between two consecutive automatic slides nearest to `liftMs`, if any. */
function nearestBoundary(
  spans: readonly SlideSpan[],
  automatic: readonly boolean[],
  liftMs: number,
): Boundary | undefined {
  let nearest: Boundary | undefined;
  let nearestDistanceMs = Infinity;
  for (let index = 0; index < spans.length - 1; index += 1) {
    if (!automatic[index] || !automatic[index + 1]) {
      continue;
    }
    const span = spans[index] as SlideSpan;
    const distanceMs = Math.abs(span.endMs - liftMs);
    if (distanceMs < nearestDistanceMs) {
      nearestDistanceMs = distanceMs;
      nearest = { index, span, nextSpan: spans[index + 1] as SlideSpan };
    }
  }
  return nearest;
}
