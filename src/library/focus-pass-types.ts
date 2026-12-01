import { FOCUS_DETECTOR_VERSION } from "../focus/focus-detector-version";
import type { FocusDetector } from "./focus-detector";
import type { PictureFocus, StoredFocus } from "./picture-focus";
import type { LibraryStore } from "./library-store";

/** A known focus skips the detector (ADR-0041); the shown picture measures sharpness (ADR-0061). */
export type DetectionInput =
  | { readonly kind: "detect"; readonly thumbnail: Blob; readonly display?: Blob }
  | { readonly kind: "known"; readonly focus: PictureFocus; readonly display?: Blob };

export interface FocusPassPorts {
  readonly store: Pick<
    LibraryStore,
    "listSlideshows" | "pictureFocus" | "thumbnailBlob" | "putPictureFocus"
  > & {
    /** Server pass input: Immich's faces or its downscaled preview (ADR-0041, ADR-0061). */
    detectionInput?(pictureId: string): Promise<DetectionInput>;
    /** Omitted, the focus carries no sharpness (ADR-0061). */
    playbackPictureBlob?(pictureId: string): Promise<Blob>;
  };
  readonly detector: FocusDetector;
  /** A detection failed for one picture: logged, the pass carries on. */
  log(error: unknown): void;
  /** An unexpected error, or the detector gone, ended the pass. */
  reportError(error: unknown): void;
  /** "Try again later" (e.g. server unreachable): the pass ends quietly and resumes (ADR-0041). */
  pausesOn?(error: unknown): boolean;
  /** E.g. deleted on another device between listing and reading: that slideshow is skipped. */
  isGone?(error: unknown): boolean;
  /** E.g. an undecodable server preview: logged as failed; any other input error ends the pass. */
  failsPictureOn?(error: unknown): boolean;
}

/** How far the pass is with one slideshow's pictures. */
export interface SlideshowSearch {
  readonly done: number;
  /** The pictures it had no current focus for when the pass took it up. */
  readonly total: number;
  /** Every one of them already had a stored focus (outdated, or asked again): "looking again". */
  readonly again: boolean;
  /** This slideshow's pictures still in `FocusPassState.failed`; outlives the pass taking it up. */
  readonly failed: number;
}

export interface FocusPassState {
  readonly running: boolean;
  /** The pass ended on a `pausesOn` error, pictures left to look at; `start`/`lookAgain` resumes. */
  readonly paused: boolean;
  /** Each slideshow with pictures still to look at, by slideshow id. */
  readonly slideshows: ReadonlyMap<string, SlideshowSearch>;
  /** The pictures the pass will still look at, the one in flight included. */
  readonly searching: ReadonlySet<string>;
  /** Every focus the pass stored since the app opened, by picture id. */
  readonly found: ReadonlyMap<string, PictureFocus>;
  /** Pictures whose detection failed this session; a later successful look removes them. */
  readonly failed: ReadonlySet<string>;
}

/** The detector failed on one picture; it is looked at again on the next pass. */
export class FocusDetectionFailedError extends Error {
  constructor(
    readonly pictureId: string,
    cause: unknown,
  ) {
    super(`finding the focus of picture "${pictureId}" failed`, { cause });
    this.name = "FocusDetectionFailedError";
  }
}

export const IDLE: FocusPassState = {
  running: false,
  paused: false,
  slideshows: new Map(),
  searching: new Set(),
  found: new Map(),
  failed: new Set(),
};

/** No record, or one an older detector found: looked at again (ADR-0041). */
export function isOutdated(record: StoredFocus | undefined): boolean {
  return record === undefined || record.detector < FOCUS_DETECTOR_VERSION;
}

/** Immich's faces gave this focus and nothing measured its sharpness on screen yet (ADR-0061). */
export function isUnmeasured(record: StoredFocus | undefined): boolean {
  return (
    record !== undefined &&
    record.focus.kind === "subject" &&
    record.focus.foundBy === "immich-faces" &&
    record.focus.sharpness === undefined
  );
}
