import type { StoredSlideshow } from "../../library/stored-slideshow";
import type { ResetUndo } from "./reset-undo";

/** Offers "Mood is now Custom" when an edit from `before` to `after` left the mood (ADR-0045). */
export function offerMoodLeftUndo(
  reset: ResetUndo,
  before: StoredSlideshow,
  after: StoredSlideshow,
  text: () => string,
  apply: (slideshow: StoredSlideshow) => void,
): void {
  if (before.mood !== undefined && after.mood === undefined) {
    reset.offer(before.id, "slideshowMood", text(), () => apply(before));
  }
}
