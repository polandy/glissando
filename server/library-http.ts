/** Requests and responses as plain values, so the handler is tested without sockets. */

import type { Readable } from "node:stream";
import { MAX_MUSIC_BYTES } from "../src/import/music-limits";
import { HTTP_METHOD } from "../src/server-library/http-library-requests";

const MIB = 1024 * 1024;
const KIB = 1024;
export const MAX_DOCUMENT_BYTES = 2 * MIB;
/** A `StoredFocus` is a handful of numbers and short strings; this is generous for one. */
export const MAX_FOCUS_BYTES = 4 * KIB;
/** A TV request is a code, an id, a command or a playback state; this is generous for one. */
export const MAX_TV_REQUEST_BYTES = 4 * KIB;

export const LIBRARY_PATH = "/api/library";
export const SLIDESHOWS_PATH = `${LIBRARY_PATH}/slideshows`;
/** The links to device slideshows, for whoever is signed in (`docs/dev/share_link/LINK_LIST.md`). */
export const LINK_COPIES_PATH = `${LIBRARY_PATH}/link-copies`;
export const MUSIC_PATH = `${LIBRARY_PATH}/music`;
/** The most bytes of one picture file a slideshow keeps for a link (ADR-0070). */
export const MAX_PICTURE_BYTES = 8 * MIB;
/** The path segment naming a slideshow's picture files (ADR-0070). */
export const PICTURES_PATH_PART = "pictures";
/** The path segment naming a picture's focus under a slideshow (ADR-0041). */
export const FOCUS_PATH_PART = "focus";
/** The public share API, no sign-in (`docs/dev/SHARE_LINK.md`). */
export const SHARE_PATH = "/api/share";
/** The TV remote's public API and the signed-in phone's part of it (`docs/dev/tv_remote/`). */
export const TV_PATH = "/api/tv";
export const LIBRARY_TV_PATH = `${LIBRARY_PATH}/tv`;
/** Asked by Caddy's forward_auth on loopback only; Caddy routes no outside request here. */
export const SHARE_PICTURE_CHECK_PATH = "/internal/share-picture";

/** The caller's address as Caddy names it (deploy/library-on.caddy). */
export const ORIGIN_HEADER = "x-glissando-origin";

export const HTTP_STATUS = {
  ok: 200,
  created: 201,
  noContent: 204,
  partialContent: 206,
  notModified: 304,
  badRequest: 400,
  notFound: 404,
  conflict: 409,
  preconditionFailed: 412,
  tooLarge: 413,
  rangeNotSatisfiable: 416,
  unsupportedMediaType: 415,
  unprocessableContent: 422,
  preconditionRequired: 428,
  tooManyRequests: 429,
  internalError: 500,
  serviceUnavailable: 503,
  insufficientStorage: 507,
} as const;

/**
 * The body as received, the note that it passed the path's `maxBodyBytes`, or, on a route that
 * takes a large upload, its chunks unread: the route reads them and the edge drains the rest.
 */
export const BODY_KIND = { received: "received", tooLarge: "tooLarge", stream: "stream" } as const;

export type RequestBody =
  | { readonly kind: "received"; readonly bytes: Uint8Array }
  | { readonly kind: "tooLarge" }
  | {
      readonly kind: "stream";
      readonly chunks: AsyncIterable<Uint8Array>;
      /** The most bytes the route accepts. */
      readonly limit: number;
    };

/** A response body the edge pipes with backpressure instead of holding whole. */
export interface StreamedBody {
  readonly readable: Readable;
  /** The `content-length` it carries. */
  readonly length: number;
}

export function isStreamedBody(body: LibraryResponse["body"]): body is StreamedBody {
  return typeof body === "object" && "readable" in body;
}

export interface LibraryRequest {
  readonly method: string;
  /** The URL's path, without the query. */
  readonly path: string;
  /** What follows the URL's `?`; absent or empty when nothing does. */
  readonly query?: string;
  /** By lower-case name. */
  readonly headers: Readonly<Record<string, string | undefined>>;
  readonly body: RequestBody;
}

export interface LibraryResponse {
  readonly status: number;
  /** By lower-case name. */
  readonly headers: Readonly<Record<string, string>>;
  readonly body: Uint8Array | string | StreamedBody;
}

/** A route that reads a large body answers after it, so its answer may come later. */
export type LibraryAnswer = LibraryResponse | Promise<LibraryResponse>;

/** The most bytes a request to `path` may carry. */
export function maxBodyBytes(path: string): number {
  if ([TV_PATH, LIBRARY_TV_PATH, SHARE_PATH].some((base) => path.startsWith(`${base}/`))) {
    return MAX_TV_REQUEST_BYTES;
  }
  if (path === MUSIC_PATH) {
    return MAX_MUSIC_BYTES;
  }
  const [, part] = segmentsUnder(SLIDESHOWS_PATH, path);
  if (part === PICTURES_PATH_PART) {
    return MAX_PICTURE_BYTES;
  }
  return part === FOCUS_PATH_PART ? MAX_FOCUS_BYTES : MAX_DOCUMENT_BYTES;
}

/** The uploads too large to hold whole; their routes read the chunks as they come. */
export function isStreamedUpload(method: string, path: string): boolean {
  if (method === HTTP_METHOD.post && path === MUSIC_PATH) {
    return true;
  }
  const [, part] = segmentsUnder(SLIDESHOWS_PATH, path);
  return method === HTTP_METHOD.put && part === PICTURES_PATH_PART;
}

const JSON_CONTENT_TYPE = "application/json";

/** JSON, a charset allowed; writes demand it so a cross-site form or `text/plain` cannot write. */
function isJsonContentType(contentType: string | undefined): boolean {
  const mediaType = contentType?.split(";", 1)[0]?.trim().toLowerCase();
  return mediaType === JSON_CONTENT_TYPE;
}

export function jsonResponse(
  status: number,
  value: unknown,
  headers: Readonly<Record<string, string>> = {},
): LibraryResponse {
  return {
    status,
    headers: { ...headers, "content-type": JSON_CONTENT_TYPE },
    body: JSON.stringify(value),
  };
}

/** The error codes the API answers (`docs/dev/server_library/HTTP_API.md`). */
export type ErrorCode =
  | "notFound"
  | "invalidDocument"
  | "invalidKind"
  | "mixedPictures"
  | "missingPictures"
  | "musicMissing"
  | "revisionChanged"
  | "revisionRequired"
  | "tooLarge"
  | "badRange"
  | "notAudio"
  | "notJson"
  | "invalidBeats"
  | "invalidLoudness"
  | "invalidFocus"
  | "newerFocus"
  | "notShared"
  | "expired"
  | "invalidExpiry"
  | "noSuchPicture"
  | "noSuchSong"
  | "notAJpeg"
  | "hashMismatch"
  | "quotaExceeded"
  | "noSuchCode"
  | "invalidCode"
  | "noSuchTv"
  | "notShown"
  | "boundToLink"
  | "tvAway"
  | "invalidState"
  | "invalidCommand"
  | "tvFull"
  | "tooManyAttempts"
  | "internalError";

export function errorResponse(
  status: number,
  error: ErrorCode,
  detail: string,
  more: Readonly<Record<string, unknown>> = {},
): LibraryResponse {
  return jsonResponse(status, { error, detail, ...more });
}

export function notFound(): LibraryResponse {
  return errorResponse(HTTP_STATUS.notFound, "notFound", "no such slideshow, music or route");
}

export function noContent(): LibraryResponse {
  return { status: HTTP_STATUS.noContent, headers: {}, body: "" };
}

const CONTENT_TYPE = "content-type";

/** The path segments after `base`, or none when `path` is not under it or has an empty one. */
export function segmentsUnder(base: string, path: string): string[] {
  const prefix = `${base}/`;
  if (!path.startsWith(prefix)) {
    return [];
  }
  const segments = path.slice(prefix.length).split("/");
  return segments.includes("") ? [] : segments;
}

/** The request's body read as JSON, or the response refusing it. */
export type JsonBodyReading =
  | { readonly kind: "json"; readonly value: unknown }
  | { readonly kind: "refused"; readonly response: LibraryResponse };

/** JSON body, else 413 `tooLarge`, 415 `notJson` or 400 `badJsonCode`, alike on every route. */
export function readJsonBody(
  request: LibraryRequest,
  tooLargeDetail: string,
  badJsonCode: ErrorCode,
): JsonBodyReading {
  if (request.body.kind === "stream") {
    throw new Error("a JSON route is never given a streamed body");
  }
  if (request.body.kind === "tooLarge") {
    return {
      kind: "refused",
      response: errorResponse(HTTP_STATUS.tooLarge, "tooLarge", tooLargeDetail),
    };
  }
  const contentType = request.headers[CONTENT_TYPE];
  if (!isJsonContentType(contentType)) {
    return {
      kind: "refused",
      response: errorResponse(
        HTTP_STATUS.unsupportedMediaType,
        "notJson",
        `Content-Type ${JSON.stringify(contentType ?? null)} is no application/json`,
      ),
    };
  }
  try {
    return { kind: "json", value: JSON.parse(new TextDecoder().decode(request.body.bytes)) };
  } catch (error) {
    if (error instanceof SyntaxError) {
      return {
        kind: "refused",
        response: errorResponse(HTTP_STATUS.badRequest, badJsonCode, `no JSON: ${error.message}`),
      };
    }
    throw error;
  }
}
