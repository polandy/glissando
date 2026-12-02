import { TRANSITION_EFFECTS, type TransitionEffect } from "../player/slideshow";

/** The transition's share of its slide's duration, before the cap below. */
const TRANSITION_SHARE_OF_SLIDE = 0.3;

/** No transition runs longer than this, even on a long slide. */
const MAX_TRANSITION_DURATION_MS = 1000;

/** Cycling through the catalogue never repeats one back to back. */
export function autoTransitionEffect(index: number): TransitionEffect {
  // The modulo keeps the index within the tuple's bounds.
  return TRANSITION_EFFECTS[index % TRANSITION_EFFECTS.length] as TransitionEffect;
}

/** `share` and `maxMs` take a mood's own length in place of the defaults (ADR-0045). */
export function transitionDurationMs(
  slideDurationMs: number,
  share = TRANSITION_SHARE_OF_SLIDE,
  maxMs = MAX_TRANSITION_DURATION_MS,
): number {
  return Math.min(maxMs, Math.round(slideDurationMs * share));
}
