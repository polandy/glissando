import type { SlideshowTransition } from "../library/own-timing";
import type { StoredCard, StoredPicture } from "../library/stored-slideshow";
import { pictureOf } from "./card-slide";
import { CHAPTER_SLIDE_MS, type ComposedChapter } from "./compose-chapters";
import { openingLeadMs } from "./opening-lead";
import { slideOfPicture, type SlideUnit } from "./slide-units";

/** `beforeMs[i]`: a dedicated slide ahead of unit i; `ownMs[i]`: a merged card widening it. */
export interface InsertedTime {
  readonly beforeMs: readonly number[];
  readonly ownMs: readonly number[];
}

/** Mirrors the later merge-or-insert of `composeCards` and `composeChapters`; pairs never carry. */
export function insertedTimeFor(
  openingCard: StoredCard | undefined,
  chapters: readonly ComposedChapter[],
  pictures: readonly StoredPicture[],
  units: readonly SlideUnit[],
  beatsMs: readonly number[] | undefined,
  defaultTransition: SlideshowTransition,
  transitionShare?: number,
  maxTransitionMs?: number,
): InsertedTime {
  const beforeMs = units.map(() => 0);
  const ownMs = units.map(() => 0);
  const lead = openingLeadMs(
    openingCard,
    pictures,
    units,
    beatsMs,
    defaultTransition,
    transitionShare,
    maxTransitionMs,
  );
  if (lead.mergeOntoFirstUnit) {
    ownMs[0] = (ownMs[0] as number) + lead.insertedMs;
  } else {
    beforeMs[0] = (beforeMs[0] as number) + lead.insertedMs;
  }
  for (const chapter of chapters) {
    const picture = pictureOf(pictures, chapter.anchorPictureId);
    const unitIndex = slideOfPicture(units, pictures.indexOf(picture));
    const paired = (units[unitIndex] as SlideUnit).pictureIndices.length === 2;
    if (paired) {
      beforeMs[unitIndex] = (beforeMs[unitIndex] as number) + CHAPTER_SLIDE_MS;
    } else {
      ownMs[unitIndex] = (ownMs[unitIndex] as number) + CHAPTER_SLIDE_MS;
    }
  }
  return { beforeMs, ownMs };
}

/** Independent of the beat snap's split, so computed once. */
export function realOffsetsMs(
  inserted: InsertedTime | undefined,
  unitCount: number,
): { readonly startMs: readonly number[]; readonly endMs: readonly number[] } {
  const startMs: number[] = [];
  const endMs: number[] = [];
  let priorEndMs = 0;
  for (let index = 0; index < unitCount; index += 1) {
    const beforeMs = inserted?.beforeMs[index] ?? 0;
    const ownMs = inserted?.ownMs[index] ?? 0;
    const start = priorEndMs + beforeMs;
    const end = start + ownMs;
    startMs.push(start);
    endMs.push(end);
    priorEndMs = end;
  }
  return { startMs, endMs };
}
