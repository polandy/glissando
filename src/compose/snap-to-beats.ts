import { realOffsetsMs, type InsertedTime } from "./inserted-time";

export { snapToNextBeat } from "./snap-to-next-beat";

/** Beats per phrase: a bar of four, so a change on a phrase start sits where the music turns. */
const BEATS_PER_PHRASE = 4;

/** Own durations snap within their slack; the next automatic slide absorbs the rest (ADR-0021). */
export function snapToBeats(
  durationsMs: readonly number[],
  /** Per slide: whether its duration is automatic, and so may change without a slack limit. */
  automatic: readonly boolean[],
  /** In ms of the playlist, ascending. */
  beatsMs: readonly number[],
  minSlideMs: number,
  /** The last slide, if it has no automatic one ahead, may end on a beat too. */
  endOnBeat = false,
  inserted?: InsertedTime,
): number[] {
  const snappedMs = [...durationsMs];
  const offsets = realOffsetsMs(inserted, durationsMs.length);
  let startMs = 0;
  for (let index = 0; index < snappedMs.length; index += 1) {
    const startOffsetMs = offsets.startMs[index] as number;
    const endOffsetMs = offsets.endMs[index] as number;
    const nextAutomatic = automatic.indexOf(true, index + 1);
    if (nextAutomatic !== -1) {
      const durationMs = snappedMs[index] as number;
      const endMs = startMs + durationMs + endOffsetMs;
      const ownBetweenMs = sum(snappedMs.slice(index + 1, nextAutomatic));
      const nextEndOffsetMs = offsets.endMs[nextAutomatic] as number;
      const nextEndMs =
        startMs +
        durationMs +
        ownBetweenMs +
        (snappedMs[nextAutomatic] as number) +
        nextEndOffsetMs;
      const latestMs = Math.min(
        nextEndMs - ownBetweenMs - minSlideMs + endOffsetMs - nextEndOffsetMs,
        automatic[index] ? Infinity : startMs + startOffsetMs + 2 * durationMs - minSlideMs,
      );
      const earliestMs = startMs + startOffsetMs + minSlideMs;
      const beatMs = nearestBeatMs(beatsMs, endMs, earliestMs, latestMs);
      if (beatMs !== undefined) {
        snappedMs[index] = beatMs - startMs - endOffsetMs;
        snappedMs[nextAutomatic] =
          nextEndMs - beatMs - ownBetweenMs + endOffsetMs - nextEndOffsetMs;
      }
    } else if (endOnBeat) {
      const durationMs = snappedMs[index] as number;
      const slackMs = durationMs - minSlideMs;
      const endMs = startMs + durationMs + endOffsetMs;
      const beatMs = nearestBeatMs(beatsMs, endMs, endMs - slackMs, endMs + slackMs);
      if (beatMs !== undefined) {
        snappedMs[index] = beatMs - startMs - endOffsetMs;
      }
    }
    startMs += snappedMs[index] as number;
  }
  return snappedMs;
}

function sum(durationsMs: readonly number[]): number {
  return durationsMs.reduce((total, durationMs) => total + durationMs, 0);
}

/** Prefers a phrase start at most half a beat further than the nearest beat. */
function nearestBeatMs(
  beatsMs: readonly number[],
  targetMs: number,
  earliestMs: number,
  latestMs: number,
): number | undefined {
  let nearest: number | undefined;
  let nearestIndex = -1;
  let nearestPhrase: number | undefined;
  beatsMs.forEach((beatMs, index) => {
    if (beatMs < earliestMs || beatMs > latestMs) return;
    if (nearest === undefined || distance(beatMs, targetMs) < distance(nearest, targetMs)) {
      nearest = beatMs;
      nearestIndex = index;
    }
    const startsPhrase = index % BEATS_PER_PHRASE === 0;
    if (
      startsPhrase &&
      (nearestPhrase === undefined ||
        distance(beatMs, targetMs) < distance(nearestPhrase, targetMs))
    ) {
      nearestPhrase = beatMs;
    }
  });
  if (nearest === undefined || nearestPhrase === undefined) return nearest;
  const nextMs = beatsMs[nearestIndex + 1];
  const previousMs = beatsMs[nearestIndex - 1];
  const oneBeatMs =
    nextMs !== undefined ? nextMs - nearest : previousMs !== undefined ? nearest - previousMs : 0;
  return distance(nearestPhrase, targetMs) <= distance(nearest, targetMs) + oneBeatMs / 2
    ? nearestPhrase
    : nearest;
}

function distance(aMs: number, bMs: number): number {
  return Math.abs(aMs - bMs);
}
