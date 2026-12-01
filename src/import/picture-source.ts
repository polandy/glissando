import type { PictureFocus } from "../library/picture-focus";
import type { PictureIdentity } from "../library/picture-identity";
import type { DecodedPicture } from "./downscale";
import type { ExifGps } from "./exif-gps";

/** A picture read from its source: downscaled, with the focus the source already knows. */
export interface ReadPicture {
  readonly decoded: DecodedPicture;
  /** Null when the source knows none; the on-device pass looks for it later (ADR-0012). */
  readonly focus: PictureFocus | null;
  /** The clip of a video: `decoded` is its poster, the frame at the excerpt's start (ADR-0034). */
  readonly video?: ReadVideo;
  /** Absent for a video, or a picture with no GPS tag; resolved to a place at import (ADR-0043). */
  readonly gps?: ExifGps;
}

/** A video's original file as chosen, with the length of the whole clip. */
export interface ReadVideo {
  readonly blob: Blob;
  readonly sourceMs: number;
}

/** `identify()` is cheap, so a duplicate is known before the picture is read (ADR-0016). */
export interface PictureSource {
  readonly fileName: string;
  readonly mimeType: string;
  identify(): Promise<PictureIdentity>;
  read(signal?: AbortSignal): Promise<ReadPicture>;
}

/** A picture whose bytes could not be fetched from its source; the import skips it. */
export class PictureNotDownloadedError extends Error {
  constructor(
    readonly fileName: string,
    options?: ErrorOptions,
  ) {
    super(`the picture "${fileName}" could not be downloaded`, options);
    this.name = "PictureNotDownloadedError";
  }
}
