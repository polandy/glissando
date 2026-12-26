import { HTTP_INSUFFICIENT_STORAGE } from "./http-library-requests";
import {
  ServerLibraryNotFoundError,
  ServerLibraryRefusedError,
  ServerLibraryUnavailableError,
} from "./server-library-client";

/** Why a link copy could not be made (share_link/DEVICE_COPY.md, Failures). */
export const LINK_COPY_FAILURE = {
  /** Every picture is a video clip. */
  noPictures: "noPictures",
  pictureMissing: "pictureMissing",
  pictureUnreadable: "pictureUnreadable",
  songMissing: "songMissing",
  serverUnavailable: "serverUnavailable",
  quotaExceeded: "quotaExceeded",
  serverStorageFull: "serverStorageFull",
  /** Deleted on the server while uploading; the next try makes a new one. */
  copyGone: "copyGone",
  refused: "refused",
} as const;

export type LinkCopyFailure = (typeof LINK_COPY_FAILURE)[keyof typeof LINK_COPY_FAILURE];

/** The refusal of a picture that would pass the slideshow's quota. */
const QUOTA_CODE = "quotaExceeded";

/** Its message and reason name no title, file or id; those stay in `cause`. */
export class LinkCopyError extends Error {
  override readonly name = "LinkCopyError";

  constructor(
    readonly reason: LinkCopyFailure,
    options?: ErrorOptions,
  ) {
    super(`the link copy failed: ${reason}`, options);
  }
}

/** A server client's error as a `LinkCopyError`; any other error, an abort too, as it is. */
export function asLinkCopyError(error: unknown): unknown {
  const reason = serverFailure(error);
  return reason === undefined ? error : new LinkCopyError(reason, { cause: error });
}

function serverFailure(error: unknown): LinkCopyFailure | undefined {
  if (error instanceof ServerLibraryUnavailableError) return LINK_COPY_FAILURE.serverUnavailable;
  if (error instanceof ServerLibraryNotFoundError) return LINK_COPY_FAILURE.copyGone;
  if (!(error instanceof ServerLibraryRefusedError)) return undefined;
  if (error.code === QUOTA_CODE) return LINK_COPY_FAILURE.quotaExceeded;
  return error.status === HTTP_INSUFFICIENT_STORAGE
    ? LINK_COPY_FAILURE.serverStorageFull
    : LINK_COPY_FAILURE.refused;
}
