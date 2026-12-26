import type { NewSlideshowSongs } from "../start/new-slideshow-song";
import type { ChosenSongMarks } from "../sample-music/chosen-song-marks";
import type { CutOffImports } from "../import/cut-off-imports";
import type { RunningImports } from "../import/running-imports";
import type { SetAsideHandover } from "../import/set-aside-handover";
import type { SkippedFilesHandover } from "../import/skipped-files-handover";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import type { FocusPass } from "../../library/focus-pass";
import type { MusicAnalysisPass } from "../../library/music-analysis-pass";
import type { SlideshowHome } from "./slideshow-storage";
import type { RouteStore } from "./slideshow-home";
import type { ExportOutcome, ExportProgress } from "../glissando-file/export-job";
import type { Toaster } from "../toast/toaster";
import type { ReadClipPeaks } from "../clip-editor/clip-sound-wave";
import type { MusicEditorAudio } from "../music-editor/music-editor-audio";
import type { DecodeClipSound, MusicOutput } from "../../player";
import type { SongIntakeDevice } from "../music-editor/song-intake";
import type { SamplePreview } from "../sample-music/sample-preview";
import type { MusicEditorDetailsStore } from "../music-editor/music-editor-details";
import type { FineSettingsFoldStore } from "../screens/slideshow/fine-settings-fold";
import type { PlaybackQuality } from "../settings/playback-quality";
import type { VideoExportDevice } from "../video-export/slideshow-video-export";
import type { HtmlExportDevice } from "../html-export/slideshow-html-export";
import type { ServerSlideshowSessions } from "../server-library/server-slideshow-sessions";

/** The slideshow screen plus the picture editor, music editor, TV remote and player it can switch to. */
export interface SlideshowRouteProps {
  /** Where the slideshow lives; a server slideshow's store spares no media and measures none. */
  store: RouteStore;
  home: SlideshowHome;
  /** The server library is on: a device slideshow's screen tells where its pictures are from. */
  serverOn: boolean;
  /** "Keep a copy on this device" of a server slideshow, as shown. */
  onKeepCopy: (slideshow: StoredSlideshow) => void;
  /** "Save on the server" of a device slideshow, as shown. */
  onSaveOnServer: (slideshow: StoredSlideshow) => void;
  /** The share link, a device slideshow's through its copy, and the TV session. */
  serverSessions: Pick<
    ServerSlideshowSessions,
    "newShareLinkSession" | "newDeviceCopySession" | "newTvSession" | "tvRemotes" | "reachability"
  >;
  /** Updates automatic motions and focus marks as it goes; "Look again" asks it (ADR-0041). */
  focusPass: Pick<FocusPass, "state" | "subscribe" | "lookAgain">;
  /** Puts changes on beats and levels songs as it goes; a mood reads its tempo (ADR-0045). */
  analysisPass: Pick<MusicAnalysisPass, "state" | "subscribe" | "listenFor">;
  toaster: Toaster;
  newId: () => string;
  now: () => Date;
  random: () => number;
  slideshowId: string;
  /** The export running in the background, of this slideshow or another. */
  exportProgress: ExportProgress | null;
  onExport: () => Promise<ExportOutcome>;
  /** What "Save as video" needs of the browser. */
  videoExport: VideoExportDevice;
  /** What "Save as web page" needs of the browser. */
  htmlExport: HtmlExportDevice;
  /** The player layer is open over the screen, starting at this picture or, null, at the start. */
  playing: { readonly pictureId: string | null } | null;
  /** The quality a server slideshow plays in on this device. */
  playbackQuality: PlaybackQuality;
  /** The picture editor is open on this picture, in place of the screen. */
  editingPictureId: string | null;
  /** The music editor is open, in place of the screen. */
  editingMusic: boolean;
  /** The remote of the TV that shows this slideshow is open, in place of the screen. */
  showingTv: boolean;
  musicAudio: MusicEditorAudio;
  /** Where the player's music sounds. */
  musicOutput: MusicOutput;
  /** Decodes a video clip's sound for Web Audio (ADR-0035); without it, every clip plays silent. */
  decodeClipSound: DecodeClipSound;
  /** Reads a video clip's sound into the waveform the clip editor shows. */
  readClipPeaks: ReadClipPeaks;
  /** Reads songs picked in the music editor and stores their audio where the slideshow lives. */
  songIntake: SongIntakeDevice;
  /** Plays a sample track's preview (SAMPLE_MUSIC.md); `undefined` when the build has none. */
  samplePreview?: SamplePreview | undefined;
  /** Whether the info panel's "Fine settings" fold is open, kept on this device (ADR-0048). */
  fineSettingsFold: FineSettingsFoldStore;
  /** Whether the music editor shows its details, kept on this device. */
  musicEditorDetails: MusicEditorDetailsStore;
  /** Which slideshows still hold the song Glissando chose, on this device (ADR-0067). */
  chosenSongMarks: ChosenSongMarks;
  /** The pictures the import set aside, offered on the screen and held in memory. */
  setAside: SetAsideHandover;
  /** The files the import left out, named on the screen until acknowledged. */
  skippedFiles: SkippedFilesHandover;
  /** The imports that go on behind their slideshows (ADR-0069). */
  runningImports: RunningImports;
  /** The imports that ended with their tab, told of on the screen until decided on. */
  cutOffImports: CutOffImports;
  /** Turns off a deleted device slideshow's link and deletes its copy on the server. */
  deviceLinks: { forget(slideshowId: string): Promise<void> };
  /** The song that may still be on its way to this slideshow. */
  newSlideshowSongs: Pick<NewSlideshowSongs, "isComing" | "subscribe" | "follow">;
  /** Also taken when the slideshow is no longer on this device. */
  onBack: () => void;
  onPlay: () => void;
  /** Plays from a picture: from the strip's selection bar, the viewer and the picture editor. */
  onPlayFrom: (pictureId: string) => void;
  /** The slideshow was just created: its Play button pulses once on arrival. */
  pulsePlay?: boolean;
  /** "Add media", with the slideshow as shown. */
  onAddPictures: (slideshow: StoredSlideshow) => void;
  /** Pictures just added: marked as new, and the toast's undo takes them out. */
  addedPictureIds: readonly string[];
  /** Opens the picture editor on a picture, from the screen or from the editor itself. */
  onEdit: (pictureId: string) => void;
  onEditMusic: () => void;
  /** The slideshow and its media are gone from the device. */
  onDeleted: () => void;
  /** The slideshow was deleted elsewhere, e.g. in another tab, while it was shown. */
  onGone: () => void;
  onError: (error: unknown) => void;
  /** Logs an error the user need not be told about. */
  log: (error: unknown) => void;
}
