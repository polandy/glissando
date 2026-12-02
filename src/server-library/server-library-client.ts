import type { MusicBeats } from "../beats";
import type { MusicLoudness } from "../loudness";
import type { StoredFocus } from "../library/picture-focus";
import type { ApiMismatch } from "./library-api-version";
import type { ServerDocument } from "./server-document";

/** Rejects with `ServerLibraryUnavailableError`, `…NotFoundError` or `…RefusedError`. */
export interface ServerLibraryClient {
  /** Whether `./api/library` answers the library service's discovery; rejects with `ServerLibraryIncompatibleError` when the API versions do not fit. */
  discover(): Promise<boolean>;
  /** Newest first. */
  listSlideshows(): Promise<readonly ServerSlideshowRecord[]>;
  getSlideshow(id: string): Promise<ServerSlideshowRecord>;
  createSlideshow(document: ServerDocument): Promise<ServerSlideshowCreated>;
  /** A stale `revision` rejects with `ServerRevisionChangedError` carrying the current one. */
  replaceSlideshow(id: string, revision: number, document: ServerDocument): Promise<number>;
  deleteSlideshow(id: string): Promise<void>;
  /** Stores the audio and answers its `musicId`. */
  uploadMusic(audio: Blob, mimeType: string): Promise<string>;
  music(musicId: string): Promise<Blob>;
  /** The beats a device found in the music (ADR-0021); `undefined` while none has listened yet. */
  musicBeats(musicId: string): Promise<MusicBeats | undefined>;
  /** Keeps the beats found beside the music, replacing any found before. */
  putMusicBeats(musicId: string, beats: MusicBeats): Promise<void>;
  /** The loudness a device measured for the music; `undefined` while none has measured it yet. */
  musicLoudness(musicId: string): Promise<MusicLoudness | undefined>;
  /** Keeps the loudness measured beside the music, replacing any found before. */
  putMusicLoudness(musicId: string, loudness: MusicLoudness): Promise<void>;
  /** The stored focus of a slideshow's pictures that have one (ADR-0041). */
  slideshowFocus(slideshowId: string): Promise<ReadonlyMap<string, StoredFocus>>;
  /** Replaces an older focus; `"newerKept"` when the server's detector is at least as new. */
  putPictureFocus(
    slideshowId: string,
    assetId: string,
    stored: StoredFocus,
  ): Promise<"stored" | "newerKept">;
}

/** A slideshow as the server keeps it. */
export interface ServerSlideshowRecord {
  readonly id: string;
  /** 1 on create, +1 on every accepted replace. */
  readonly revision: number;
  readonly document: ServerDocument;
}

/** A slideshow's link as the private API answers it (share_link/HTTP_API.md, Private). */
export interface ShareLink {
  /** 22 characters of base64url: the link's last path segment. */
  readonly token: string;
  /** ISO 8601 date-time. */
  readonly createdAt: string;
  /** ISO 8601 date-time the link stops working at; null for a link that never does. */
  readonly expiresAt: string | null;
}

export interface ServerSlideshowCreated {
  readonly id: string;
  readonly revision: number;
}

/** The discovery answered, but the app and the server speak API versions that do not fit. */
export class ServerLibraryIncompatibleError extends Error {
  constructor(readonly mismatch: ApiMismatch) {
    super(
      mismatch === "clientTooOld"
        ? "the Glissando server needs a newer app"
        : "the Glissando server is older than this app works with",
    );
    this.name = "ServerLibraryIncompatibleError";
  }
}

/** The server cannot be reached, or failed (5xx). */
export class ServerLibraryUnavailableError extends Error {
  constructor(request: string, options?: ErrorOptions) {
    super(`the Glissando server did not answer ${request}`, options);
    this.name = "ServerLibraryUnavailableError";
  }
}

/** No slideshow or music with that id on the server. */
export class ServerLibraryNotFoundError extends Error {
  constructor(request: string) {
    super(`the Glissando server has nothing for ${request}`);
    this.name = "ServerLibraryNotFoundError";
  }
}

/** The slideshow changed on the server since the revision an edit named. */
export class ServerRevisionChangedError extends Error {
  constructor(readonly current: ServerSlideshowRecord) {
    super(
      `slideshow "${current.id}" changed on the Glissando server; its revision is now ${String(current.revision)}`,
    );
    this.name = "ServerRevisionChangedError";
  }
}

export type RefusedContent = "slideshow" | "music" | "focus";

/** The server refused a request as invalid, e.g. `invalidDocument`, `musicMissing`, `tooLarge`. */
export class ServerLibraryRefusedError extends Error {
  constructor(
    request: string,
    readonly status: number,
    readonly code: string,
    readonly detail: string,
    /** What the refused request carried or asked for. */
    readonly refused: RefusedContent,
  ) {
    super(`the Glissando server refused ${request} (${String(status)} ${code}): ${detail}`);
    this.name = "ServerLibraryRefusedError";
  }
}
