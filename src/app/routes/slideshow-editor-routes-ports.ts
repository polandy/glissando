import type { StoredSlideshow } from "../../library/stored-slideshow";
import type { SlideshowDetails } from "../screens/view-models";
import type { MoodSheetPorts } from "../screens/slideshow/mood-sheet-ports";
import type { TvRemotes } from "../tv-remote/tv-remote-holder";
import type { SlideshowEditor } from "../editing/slideshow-editor";
import type { PicturesFocus } from "../focus/pictures-focus";
import type { SlideshowRouteProps } from "./slideshow-route-props";

/** What the picture editor, music editor and TV remote routes of one slideshow are handed. */
export interface SlideshowEditorRoutesPorts extends Pick<
  SlideshowRouteProps,
  | "store"
  | "focusPass"
  | "analysisPass"
  | "editingPictureId"
  | "showingTv"
  | "onBack"
  | "onEdit"
  | "onPlayFrom"
  | "onError"
  | "log"
  | "readClipPeaks"
  | "musicAudio"
  | "songIntake"
  | "samplePreview"
  | "musicEditorDetails"
  | "chosenSongMarks"
  | "toaster"
> {
  stored: StoredSlideshow;
  details: SlideshowDetails;
  moodSheet: MoodSheetPorts;
  tvRemotes: TvRemotes;
  editor: SlideshowEditor;
  focus: PicturesFocus;
  passPaused: boolean;
  saving: boolean;
}
