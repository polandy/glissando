import type { SkippedGroup } from "../../import/skipped-files-handover";

/** The files the import left out, as the slideshow's screen names them. */
export interface SkippedOffer {
  readonly groups: readonly SkippedGroup[];
  readonly onAcknowledge: () => void;
}
