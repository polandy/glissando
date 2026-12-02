import type { StoredSlideshow } from "../library/stored-slideshow";
import { slideshowDurationMs } from "./slideshow-duration-ms";

export interface TotalDuration {
  readonly ms: number;
  /** Shown with "ca." until the beats of every song are found. */
  readonly approximate: boolean;
}

/** The one length every view reads: the stamped composed length, else an estimate without beats. */
export function storedDuration(stored: StoredSlideshow): TotalDuration {
  if (stored.durationMs !== undefined) {
    return { ms: stored.durationMs, approximate: stored.durationApproximate === true };
  }
  return { ms: slideshowDurationMs(stored), approximate: stored.songs.length > 0 };
}
