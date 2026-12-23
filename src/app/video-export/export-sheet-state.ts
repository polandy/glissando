import type {
  AudioCodecChoice,
  ExportCapabilities,
  ExportProgress,
  ExportTarget,
  PresetId,
  UnsupportedReason,
  VideoExportResult,
} from "../../video-export";
import type { Clock } from "../../player";

/** One export as the sheet starts it; `Preview` is the canvas the export just drew. */
export interface ExportRun<Preview> {
  readonly preset: PresetId;
  readonly audioCodec: AudioCodecChoice | null;
  readonly target: ExportTarget;
  readonly signal: AbortSignal;
  /** What the time left is measured with. */
  readonly clock: Clock;
  onProgress(progress: ExportProgress, preview: Preview): void;
}

/** What the sheet needs of the browser and the export (video_export/SHEET.md). */
export interface VideoExportPorts<Preview> {
  probe(withAudio: boolean): Promise<ExportCapabilities>;
  /** The 1-based number of the first video slide's clip this browser cannot decode, if any. */
  undecodableClip(): Promise<number | null>;
  /** Quota minus usage of the origin's storage; null where the browser cannot tell. */
  freeBytes(): Promise<number | null>;
  canPickSaveFile(): boolean;
  /** Null when the user dismissed the picker. */
  pickSaveTarget(fileName: string): Promise<ExportTarget | null>;
  privateExportTarget(fileName: string): Promise<ExportTarget>;
  run(job: ExportRun<Preview>): Promise<VideoExportResult>;
  keepScreenAwake(): { release(): void };
  readonly clock: Clock;
  readonly visibility: {
    isHidden(): boolean;
    onChange(listener: (hidden: boolean) => void): () => void;
  };
  canShare(file: File): boolean;
  /** Rejects with an "AbortError" when the user dismissed the share sheet. */
  share(file: File): Promise<void>;
  download(file: File): void;
  /** An error the sheet shows in its own words. */
  log(error: unknown): void;
}

/** The slideshow being exported. */
export interface ExportSubject {
  readonly title: string;
  readonly durationMs: number;
  readonly durationApproximate?: boolean | undefined;
  readonly withMusic: boolean;
  /** Music or a clip with sound: the file gets an audio track. */
  readonly withAudio: boolean;
}

export interface SpaceShortage {
  readonly freeBytes: number;
  readonly neededBytes: number;
  /** The largest smaller preset whose estimate fits; null when none does. */
  readonly fitting: PresetId | null;
}

/** How a finished file reaches the user: already saved, the share sheet or a download. */
export type Delivery = "saved" | "share" | "download";

export const RUNNING = "running";

export type ExportSheetState =
  | { readonly kind: "probing" }
  | { readonly kind: "unsupported"; readonly reason: UnsupportedReason }
  /** A video slide's clip cannot be decoded here; named before anything is rendered. */
  | { readonly kind: "clip-unsupported"; readonly clip: number }
  | {
      readonly kind: "choose";
      readonly available: readonly PresetId[];
      readonly preset: PresetId;
      readonly audioCodec: AudioCodecChoice | null;
      readonly spaceShortage: SpaceShortage | null;
      /** "Video erstellen" was pressed; the target is being opened. */
      readonly starting: boolean;
    }
  | {
      readonly kind: typeof RUNNING;
      readonly preset: PresetId;
      readonly framesDone: number;
      readonly framesTotal: number;
      /** Null until the first frame gave a time per frame. */
      readonly remainingMs: number | null;
      /** The work stood still in the background and the user has not said OK yet. */
      readonly pausedInBackground: boolean;
    }
  | {
      readonly kind: "done";
      readonly preset: PresetId;
      readonly file: File;
      readonly delivery: Delivery;
    }
  | {
      readonly kind: "storage-full";
      readonly preset: PresetId;
      readonly frameReached: number;
      readonly framesTotal: number;
      readonly missingBytes: number;
    }
  | { readonly kind: "failed"; readonly error: Error };
