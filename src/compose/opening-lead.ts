import type { SlideshowTransition } from "../library/own-timing";
import type { StoredCard, StoredPicture } from "../library/stored-slideshow";
import { CARD_REVEAL_MS } from "../player/card-timing";
import { CARD_ALONE_MS, CARD_HOLD_MS, CARD_SLIDE_MS, pictureOf } from "./card-slide";
import { pictureTransition } from "./picture-transition";
import { snapToNextBeat } from "./snap-to-next-beat";
import { slideOfPicture, type SlideUnit } from "./slide-units";

/** How much real time the opening card adds before the beat snap, and where (ADR-0032). */
export interface OpeningLead {
  readonly insertedMs: number;
  /** True: widens slide unit 0's chosen duration. False: a dedicated slide plays before it. */
  readonly mergeOntoFirstUnit: boolean;
}

const NO_LEAD: OpeningLead = { insertedMs: 0, mergeOntoFirstUnit: false };

/** Decided ahead of the beat snap; checks a video against its usual, stricter transition length. */
export function openingLeadMs(
  card: StoredCard | undefined,
  pictures: readonly StoredPicture[],
  units: readonly SlideUnit[],
  beatsMs: readonly number[] | undefined,
  defaultTransition: SlideshowTransition,
  transitionShare?: number,
  maxTransitionMs?: number,
): OpeningLead {
  if (card === undefined || card.title === "") {
    return NO_LEAD;
  }
  if (card.background.kind === "colour") {
    return { insertedMs: CARD_SLIDE_MS, mergeOntoFirstUnit: false };
  }
  if (!card.motion) {
    return { insertedMs: CARD_SLIDE_MS, mergeOntoFirstUnit: false };
  }
  const picture = pictureOf(pictures, card.background.pictureId);
  const unitIndex = slideOfPicture(units, pictures.indexOf(picture));
  const structurallyMergeable =
    unitIndex === 0 && (units[0] as SlideUnit).pictureIndices.length === 1;
  const revealAtMs = snapToNextBeat(beatsMs, CARD_HOLD_MS);
  const leadMs = revealAtMs + CARD_REVEAL_MS;
  const mergeable =
    structurallyMergeable &&
    fitsFirstUnit(picture, units, revealAtMs, defaultTransition, transitionShare, maxTransitionMs);
  return mergeable
    ? { insertedMs: leadMs, mergeOntoFirstUnit: true }
    : { insertedMs: leadMs + CARD_ALONE_MS, mergeOntoFirstUnit: false };
}

/** A non-video always fits; a video must clear its usual transition-out first. */
function fitsFirstUnit(
  picture: StoredPicture,
  units: readonly SlideUnit[],
  revealAtMs: number,
  defaultTransition: SlideshowTransition,
  transitionShare?: number,
  maxTransitionMs?: number,
): boolean {
  if (picture.video === undefined) {
    return true;
  }
  const durationMs = picture.video.endMs - picture.video.startMs;
  const transitionOutMs =
    pictureTransition(
      0,
      units.length,
      picture,
      durationMs,
      defaultTransition,
      transitionShare,
      maxTransitionMs,
    )?.durationMs ?? 0;
  return revealAtMs + CARD_REVEAL_MS <= durationMs - transitionOutMs;
}
