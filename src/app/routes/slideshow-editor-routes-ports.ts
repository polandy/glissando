import type { StoredSlideshow } from "../../library/stored-slideshow";
import type { SlideshowEditor } from "../editing/slideshow-editor";
import type { PicturesFocus } from "../focus/pictures-focus";
import type { SlideshowRouteProps } from "./slideshow-route-props";

/** What the picture editor and music editor routes of one slideshow are handed. */
export interface SlideshowEditorRoutesPorts extends Pick<
  SlideshowRouteProps,
  | "store"
  | "focusPass"
  | "analysisPass"
  | "editingPictureId"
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
  editor: SlideshowEditor;
  focus: PicturesFocus;
  passPaused: boolean;
  saving: boolean;
}
