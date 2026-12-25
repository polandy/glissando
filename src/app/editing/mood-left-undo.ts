import { returnToMood } from "../../library/slideshow-edits-mood";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import { MOOD_SETTING, type ResetUndo } from "./reset-undo";

/** Offers "Mood is now Custom" when an edit from `before` left the mood (ADR-0045). */
export function offerMoodLeftUndo(
  reset: ResetUndo,
  before: StoredSlideshow,
  current: () => StoredSlideshow,
  text: () => string,
  apply: (slideshow: StoredSlideshow) => void,
): void {
  if (before.mood !== undefined && current().mood === undefined) {
    reset.offer(before.id, MOOD_SETTING, text(), () => apply(returnToMood(current(), before)));
  }
}
