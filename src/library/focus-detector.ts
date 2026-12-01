import type { PictureFocus } from "./picture-focus";

/** Finds where a picture's people sit, from its stored thumbnail (see ADR-0012). */
export interface FocusDetector {
  /** With `display`, also measures sharpness (ADR-0061); `FocusDetectorGoneError` once dead. */
  detect(thumbnail: Blob, display?: Blob): Promise<PictureFocus>;
  /** Measures the sharpness of a focus found elsewhere (ADR-0061); rejects as `detect` does. */
  measure(display: Blob, focus: PictureFocus): Promise<PictureFocus>;
}

/** The worker crashed or detects nothing any more: every later detection would fail too. */
export class FocusDetectorGoneError extends Error {
  override readonly name = "FocusDetectorGoneError";
}
