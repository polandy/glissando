import { MAX_TITLE_LENGTH } from "./slideshow-edits";
import type { StoredSlideshow } from "./stored-slideshow";

/** A copy that shares the original's media, which the store keeps while any slideshow uses it. */
export function copyOfSlideshow(
  source: StoredSlideshow,
  own: Pick<StoredSlideshow, "id" | "title" | "createdAt">,
): StoredSlideshow {
  return { ...source, ...own, title: own.title.slice(0, MAX_TITLE_LENGTH).trim() };
}
