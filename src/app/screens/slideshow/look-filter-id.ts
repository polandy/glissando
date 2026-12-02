import type { SlideshowLook } from "../../../player";

/** Prefixed so several `LookFilterDefs` share a document; null for "none", which needs none. */
export function lookFilterId(prefix: string, look: SlideshowLook): string | null {
  return look === "none" ? null : `look-filter-${prefix}-${look}`;
}

/** The CSS `filter` value for `look` under `prefix`; "" for "none" (no grading). */
export function lookFilterUrl(prefix: string, look: SlideshowLook): string {
  const id = lookFilterId(prefix, look);
  return id === null ? "" : `url(#${id})`;
}
