import type { ChosenSongMarks } from "../sample-music/chosen-song-marks";
import type { FocusPass } from "../../library/focus-pass";
import type { MusicAnalysisPass } from "../../library/music-analysis-pass";
import type { ImmichAvailability } from "../../immich/immich-availability";
import type { ImmichClient } from "../../immich/immich-client";
import type { DecodeClipSound, MusicOutput } from "../../player";
import type { LibraryStore } from "../../library/library-store";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import type { PwaStatus } from "../../pwa/pwa-status";
import type { ServerLibrary } from "../../server-library/server-library";
import type { MediaDecoders } from "../../glissando-file/media-decoders";
import type { ErrorReporter } from "../errors/error-reporter";
import type { LaunchQueue } from "../glissando-file/launched-files";
import type { AddPicturesSession } from "../add-pictures/add-pictures-session";
import type { ReadClipPeaks } from "../clip-editor/clip-sound-wave";
import type { SlideshowHome } from "../routes/slideshow-storage";
import type { CutOffImports } from "../import/cut-off-imports";
import type { PictureIntake } from "../import/picture-intake";
import type { MusicEditorAudio } from "../music-editor/music-editor-audio";
import type { SongIntakeDevice } from "../music-editor/song-intake";
import type { SamplePreview } from "../sample-music/sample-preview";
import type { Navigator } from "../navigation/navigator";
import type { AppSettings } from "../settings/app-settings";
import type { PersistencePrompt } from "../storage/persistence-prompt";
import type { Toaster } from "../toast/toaster";
import type { HtmlExportDevice } from "../html-export/slideshow-html-export";
import type { VideoExportDevice } from "../video-export/slideshow-video-export";
import type { ServerSlideshowSessions } from "../server-library/server-slideshow-sessions";
import type { BuildInfo } from "../settings/build-info";
import type { FrameDevice } from "../frame/browser-frame-device";
import type { FrameCardPreference } from "../frame/frame-card-preference";
import type { FramePreferences } from "../frame/frame-preferences";
import type { DemoSlideshowServices } from "../start/demo-slideshow-services";
import type { MusicEditorDetailsStore } from "../music-editor/music-editor-details";
import type { LinkListSession } from "../link-list/link-list-session";
import type { WhatsNew } from "../whatsnew/whats-new.svelte";
import type { FineSettingsFoldStore } from "../screens/slideshow/fine-settings-fold";

/** What `main.ts` wires into the app; share link and "Show on TV" come from the sessions. */
export interface AppServices extends ServerSlideshowSessions {
  readonly store: LibraryStore;
  readonly navigator: Navigator;
  readonly toaster: Toaster;
  readonly reportError: ErrorReporter;
  readonly settings: AppSettings;
  readonly persistencePrompt: PersistencePrompt;
  /** Installing, offline use and updates (docs/dev/app/INSTALLING_AND_OFFLINE.md). */
  readonly pwa: PwaStatus;
  /** Where the music sounds, in the player and the music editor; unlocked by a user gesture. */
  readonly musicOutput: MusicOutput;
  /** Decodes a video clip's sound for Web Audio (ADR-0035); without it, every clip plays silent. */
  readonly decodeClipSound: DecodeClipSound;
  /** Decoding and playing the music in the music editor. */
  readonly musicAudio: MusicEditorAudio;
  /** Reads a video clip's sound into the waveform the clip editor shows. */
  readonly readClipPeaks: ReadClipPeaks;
  /** Looks for the pictures' focus in the background (ADR-0012); started as the app opens. */
  readonly focusPass: FocusPass;
  /** Looks for a server slideshow's focus as it opens and keeps it on the server (ADR-0041). */
  readonly serverFocusPass: FocusPass;
  /** Finds the music's beats and loudness in the background (ADR-0051); started as the app opens. */
  readonly analysisPass: MusicAnalysisPass;
  /** Analyses a server slideshow's music as it opens and keeps the results on the server (ADR-0051). */
  readonly serverAnalysisPass: MusicAnalysisPass;
  /** Immich through the self-hosted Glissando (ADR-0013); checked as the app opens. */
  readonly immich: { readonly client: ImmichClient; readonly availability: ImmichAvailability };
  /** Its availability is asked whenever Immich's answers. */
  readonly serverLibrary: ServerLibrary;
  /** Files the installed app was launched with; null where the browser has none. */
  readonly launchQueue: LaunchQueue | null;
  /** The address the app was opened at, e.g. `http://192.168.1.20:4173`. */
  readonly appAddress: string;
  /** Which build is running, shown in the settings. */
  readonly build: BuildInfo;
  /** What an update brought, and whether this device has seen it (docs/dev/app/WHATSNEW_SCREEN.md). */
  readonly whatsNew: WhatsNew;
  /** The settings' list of links to device slideshows (share_link/LINK_LIST.md). */
  newLinkListSession(): LinkListSession;
  newIntake(): PictureIntake;
  newAddPicturesSession(slideshow: StoredSlideshow, home: SlideshowHome): AddPicturesSession;
  /** Reads songs picked in the music editor and stores their audio where the slideshow lives. */
  songIntake(home: SlideshowHome): SongIntakeDevice;
  /** A new random id. */
  newId(): string;
  /** The current instant. */
  now(): Date;
  /** Uniform in [0, 1); what shuffles draw their order from. */
  random(): number;
  /** This screen's short edge in device pixels, what the automatic playback quality goes by. */
  screenShortEdge(): number;
  /** Deletes media no slideshow uses and no claim in any tab spares; reports failures. */
  deleteAbandonedMedia(): void;
  /** Logs an error the user was told about in other words, or need not be. */
  log(error: unknown): void;
  /** Free storage on the device in bytes; null where the browser cannot tell. */
  freeBytes(): Promise<number | null>;
  /** The largest single medium of an opened .glissando file this device can hold in memory. */
  readonly maxMediaBytes: number;
  /** Decodes an opened .glissando file's media before it is stored (ADR-0038). */
  readonly mediaDecoders: MediaDecoders;
  /** Hands a file to the browser's downloads. */
  download(file: Blob, fileName: string): void;
  /** `index.html` for a slideshow's .glissando file, which plays its unpacked folder (ADR-0038). */
  playerPage(slideshow: StoredSlideshow): Promise<string>;
  /** What the video export sheet needs of the browser (docs/dev/VIDEO_EXPORT.md). */
  readonly videoExport: VideoExportDevice;
  /** What the web page export sheet needs of the browser (docs/dev/HTML_EXPORT.md). */
  readonly htmlExport: HtmlExportDevice;
  /** Reloads the app, e.g. to get a newer version. */
  reload(): void;
  /** The picture frame's set-up choices, kept on this device (`docs/dev/app/FRAME.md`). */
  readonly framePreferences: FramePreferences;
  /** Whether the start screen offers the picture frame card, kept on this device. */
  readonly frameCardPreference: FrameCardPreference;
  /** What the picture frame needs of the browser beyond Immich and storage. */
  readonly frameDevice: FrameDevice;
  /** The start screen's "Load demo slideshow" button (docs/dev/app/INSTALLING_AND_OFFLINE.md). */
  readonly demoSlideshow: DemoSlideshowServices;
  /** Previews a sample track (SAMPLE_MUSIC.md); undefined when the build turns sample music off. */
  readonly samplePreview?: SamplePreview;
  /** Whether the slideshow screen's "Fine settings" fold is open, kept on this device (ADR-0048). */
  readonly fineSettingsFold: FineSettingsFoldStore;
  /** Whether the music editor shows its details, kept on this device (MUSIC_EDITOR.md). */
  readonly musicEditorDetails: MusicEditorDetailsStore;
  /** Which slideshows still hold the song Glissando chose, on this device (ADR-0067). */
  readonly chosenSongMarks: ChosenSongMarks;
  /** The imports that ended with their tab, on this device (library/ABANDONED_IMPORTS.md). */
  readonly cutOffImports: CutOffImports;
}
