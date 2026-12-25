import type { HtmlExportSession } from "../html-export/html-export-session";
import type { ExportPreview } from "../video-export/slideshow-video-export";
import type { VideoExportSession } from "../video-export/video-export-session";
import type { SlideshowDetails, SlideshowStorage, StorageAction } from "./view-models";
import type { ServerSlideshowRows } from "../server-library/server-slideshow-sessions";
import type { MotionPreviewPorts } from "../picture-editor/motion-preview";
import type { SongBeats } from "../../compose/playlist";
import type { MoodPreviewPorts } from "./slideshow/mood-preview-ports";
import type { SlideshowEditCommands } from "./slideshow/slideshow-edit-commands";
import type { ExportOutcome } from "../glissando-file/export-job";
import type { ExportMenuState } from "../glissando-file/export-menu";
import type { StripSelection } from "./slideshow/strip-selection";
import type { Scheduler } from "../../ui-kit/scheduler";
import type { FrameScheduler } from "../../player";
import type { SlideshowSearch } from "../../library/focus-pass";
import type { PicturesFocus } from "../focus/pictures-focus";
import type { ChapterSettingsEditor } from "../editing/chapter-settings-editor";
import type { SetAsideOffer } from "./slideshow/set-aside-offer";
import type { CutOffOffer } from "./slideshow/cut-off-offer";
import type { ImportOffer } from "./slideshow/import-offer";
import type { SkippedOffer } from "./slideshow/skipped-offer";
import type { FineSettingsFoldStore } from "./slideshow/fine-settings-fold";

/** The slideshow screen, its strip, the card sheets, and the export and delete flows. */
export interface SlideshowScreenProps {
  slideshow: SlideshowDetails;
  onBack: () => void;
  onPlay: () => void;
  /** Plays from a picture: the selection bar and the viewer offer it. */
  onPlayFrom: (pictureId: string) => void;
  /** The slideshow was just created: its Play button pulses once on arrival. */
  pulsePlay?: boolean;
  /** The pictures the import set aside; left out where none can be. */
  setAside?: SetAsideOffer | undefined;
  /** The files the import left out; absent once acknowledged. */
  skipped?: SkippedOffer | undefined;
  /** The import still bringing in pictures; absent when none does. */
  importing?: ImportOffer | undefined;
  /** The import that ended with its tab; absent when none did. */
  cutOff?: CutOffOffer | undefined;
  /** "Add media" in the strip header. */
  onAddPictures: () => void;
  /** The pictures just added, marked as new while the screen is shown. */
  newPictureIds?: ReadonlySet<string>;
  /** The tile's own ✕: removes just that picture, never the rest of the selection. */
  onRemove: (pictureId: string) => void;
  /** Earlier/Later and Shift+arrows: moves the group by `offset` steps (ADR-0019). */
  onShiftGroup: (pictureIds: readonly string[], offset: number) => void;
  /** The selection bar's Remove, or Delete/Backspace on a focused (selected) tile. */
  onRemoveGroup: (pictureIds: readonly string[]) => void;
  /** "Shuffle" in the strip header: puts the pictures in a new random order. */
  onShuffle: () => void;
  /** "Sort by date" in the strip header, offered while the order is the user's own. */
  onSortByDate: () => void;
  /** A drop: moves the group to the slot before the tile at `insertion`. */
  onMoveGroup: (pictureIds: readonly string[], insertion: number) => void;
  onRename: (typed: string) => void;
  /** The scissors on a pair, or the selection bar's "Split" (ADR-0028). */
  onSplitPair: (pictureId: string) => void;
  /** The selection bar's "Pair again" on an alone picture. */
  onRejoinPair: (pictureId: string) => void;
  /** Opens the picture editor for a picture. */
  onEdit: (pictureId: string) => void;
  /** A picture as the slideshow will show it, for F's full-screen view. */
  loadPicture: (pictureId: string) => Promise<Blob>;
  onError: (error: unknown) => void;
  /** Opens the music editor; only offered with music. */
  onEditMusic: () => void;
  /** A new map once the pass finds a song's beats restarts the preview on them (MOOD.md). */
  moodBeats: SongBeats;
  /** The Mood sheet's live preview data ports; left out while it has no pictures. */
  moodPreviewPorts: MoodPreviewPorts;
  /** The slideshow-level edits its setting sheets store, provided to them as context. */
  editCommands: SlideshowEditCommands;
  /** The trip chapters editor (TRIP_CHAPTERS.md); null while importing. */
  chapterEditor: ChapterSettingsEditor | null;
  /** The card preview runs on these. */
  previewPorts: MotionPreviewPorts;
  /** The card preview stands still. */
  reducedMotion: boolean;
  /** The user confirmed deleting the whole slideshow. */
  onDelete: () => void;
  /** The Glissando file export's state, for the Share sheet's file row and sheet. */
  exportState: ExportMenuState;
  /** Starts the Glissando file export; resolves with how it ended. */
  onExport: () => Promise<ExportOutcome>;
  /** The Share sheet opened. */
  onShareOpened: () => void;
  /** A video export of the slideshow as it is now, for the Share sheet's video row. */
  newVideoExport: () => VideoExportSession<ExportPreview>;
  /** A web page export of the slideshow as it is now, for the Share sheet's web page row. */
  newHtmlExport: () => HtmlExportSession;
  /** The primary pointer is a mouse (hovers, fine): a double-click opens a picture. */
  mousePointer: boolean;
  /** An edit is being stored. */
  saving: boolean;
  /** Where the slideshow lives; null while the server library is off. */
  storage?: SlideshowStorage | null;
  /** A server slideshow's link (share_link/IN_THE_APP.md); null for a device slideshow. */
  serverRows?: ServerSlideshowRows | null;
  onStorageAction: (action: StorageAction) => void;
  /** Whether the info panel's "Fine settings" fold is open, kept on this device (ADR-0048). */
  fineSettingsFold: FineSettingsFoldStore;
  /** The selection bar acts on this; kept by the parent across the picture editor. */
  selection?: StripSelection;
  /** The strip's 450 ms touch hold; a real timeout by default, faked in tests. */
  holdScheduler?: Scheduler;
  /** The strip's auto-scroll frames; real `requestAnimationFrame` by default, faked in tests. */
  frameScheduler?: FrameScheduler;
  /** What is known of the pictures' focus, for the Focus menu entry and its sheet (ADR-0041). */
  focus: PicturesFocus;
  /** This slideshow's progress in the background focus pass; undefined once it has none to report. */
  focusSearch?: SlideshowSearch | undefined;
  /** The focus pass paused on a retryable error (ADR-0041): the Focus sheet says so, not "waiting". */
  focusPaused: boolean;
  /** The Focus sheet's "Try again"/"Look again at all" buttons. */
  onLookAgain: (pictureIds: readonly string[]) => void;
}
