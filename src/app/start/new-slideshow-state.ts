import type { MessageKey } from "../i18n/messages";

export const NOTHING_READABLE = "nothingReadable";
export const STORAGE_FULL = "storageFull";
export const UNEXPECTED_PROBLEM = "unexpected";

/** Why no slideshow was made. */
export type NewSlideshowProblem =
  | { readonly kind: typeof NOTHING_READABLE; readonly count: number }
  | { readonly kind: typeof STORAGE_FULL }
  | { readonly kind: typeof UNEXPECTED_PROBLEM };

export interface NewSlideshowState {
  /** Pictures were chosen, and the first of them is not stored yet. */
  readonly bringingIn: boolean;
  readonly problem: NewSlideshowProblem | null;
}

/** What the library's own "New slideshow" control reads. */
export const newSlideshowLabel = (bringingIn: boolean): MessageKey =>
  bringingIn ? "start.bringingIn" : "start.newSlideshow";
