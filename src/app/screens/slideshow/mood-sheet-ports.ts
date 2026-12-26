import type { SongBeats } from "../../../compose/playlist";
import type { SlideshowDetails } from "../view-models";
import type { MoodPreviewPorts } from "./mood-preview-ports";
import type { SlideshowEditCommands } from "./slideshow-edit-commands";

/** What the Mood sheet shows and where its edits go, whichever screen opens it (MOOD.md). */
export interface MoodSheetPorts {
  readonly slideshow: SlideshowDetails;
  /** The live preview's data ports; the preview is left out while there are no pictures. */
  readonly previewPorts: MoodPreviewPorts;
  /** The pass-aware beats the preview composes and paces to. */
  readonly beats: SongBeats;
  readonly commands: Pick<
    SlideshowEditCommands,
    | "onMood"
    | "onResetMood"
    | "onEnergyPacing"
    | "onMoodTransition"
    | "onMoodMotion"
    | "onResetMoodStyle"
    | "onMoodSeconds"
    | "onMoodPictureLength"
    | "onMoodRepeatMusic"
  >;
}
