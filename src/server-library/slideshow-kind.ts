/** What a stored slideshow is: the user's own, or the copy a link shows (ADR-0070). */
export const SLIDESHOW_KIND = { slideshow: "slideshow", linkCopy: "linkCopy" } as const;

export type SlideshowKind = (typeof SLIDESHOW_KIND)[keyof typeof SLIDESHOW_KIND];

/** A stored row's kind; throws when it is none of `SLIDESHOW_KIND`. */
export function readSlideshowKind(value: unknown): SlideshowKind {
  const kind = Object.values(SLIDESHOW_KIND).find((known) => known === value);
  if (kind === undefined) {
    throw new Error(`a slideshow's kind is ${JSON.stringify(value)}, not a known one`);
  }
  return kind;
}
