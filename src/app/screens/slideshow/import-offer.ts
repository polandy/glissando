import type { RunningImportState } from "../../import/running-imports";

/** The import that goes on behind the slideshow, as its screen shows it. */
export interface ImportOffer extends RunningImportState {
  /** Ends the import; what is in stays. */
  readonly onStop: () => void;
  readonly onDismissStorageFull: () => void;
}
