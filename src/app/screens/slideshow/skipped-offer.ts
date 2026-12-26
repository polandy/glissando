import type { SkippedGroup } from "../../import/skipped-files-handover";
import type { VideoNotes } from "../../import/video-notes";

/** The files the import left out, as the slideshow's screen names them. */
export interface SkippedOffer {
  readonly groups: readonly SkippedGroup[];
  readonly videos: VideoNotes;
  readonly onAcknowledge: () => void;
}
