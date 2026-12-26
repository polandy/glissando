import type { MusicBeats } from "../beats";
import type { MusicLoudness } from "../loudness";
import type { StoredFocus } from "./picture-focus";
import type { StoredSlideshow } from "./stored-slideshow";

/** A picture's two stored renditions. */
export interface PictureBlobs {
  /** Downscaled to display resolution; what the player shows. */
  readonly display: Blob;
  /** Small rendition for tiles and covers. */
  readonly thumbnail: Blob;
}

/** Media first, the record last; media no slideshow references is an abandoned import. */
export interface LibraryStore {
  putPicture(id: string, blobs: PictureBlobs): Promise<void>;
  putMusic(id: string, blob: Blob): Promise<void>;
  /** Stores a video's original file under its media id (`StoredVideo.mediaId`). */
  putVideo(id: string, blob: Blob): Promise<void>;
  /** Writes the record atomically; replaces one with the same id. */
  saveSlideshow(slideshow: StoredSlideshow): Promise<void>;
  /**
   * `slideshow.revision` names the version the edit was made on, followed through this store's own
   * later writes; `SlideshowChangedError` when the record moved on elsewhere, `SlideshowNotFoundError`
   * when gone, so an edit never revives a deleted slideshow.
   */
  updateSlideshow(slideshow: StoredSlideshow): Promise<void>;
  /** One transaction raising the revision; `SlideshowNotFoundError` when gone; an `edit` error keeps the record. */
  updateSlideshowWith(
    id: string,
    edit: (current: StoredSlideshow) => StoredSlideshow,
  ): Promise<StoredSlideshow>;
  /** Newest first. */
  listSlideshows(): Promise<readonly StoredSlideshow[]>;
  /** Throws `SlideshowNotFoundError` for an unknown id. */
  getSlideshow(id: string): Promise<StoredSlideshow>;
  /** In one transaction, also deletes the media only it references and no claim holds, with focus, beats, loudness. */
  deleteSlideshow(id: string): Promise<void>;
  /** `signal` cancels a download where reading the picture needs one. */
  pictureBlob(id: string, signal?: AbortSignal): Promise<Blob>;
  /** The picture as the player shows it: on the device, its display rendition. */
  playbackPictureBlob(id: string, signal?: AbortSignal): Promise<Blob>;
  thumbnailBlob(id: string): Promise<Blob>;
  musicBlob(id: string): Promise<Blob>;
  /** Whether the `music` store holds `id`, re-checked every call (a slideshow may be deleted meanwhile). */
  hasMusic(id: string): Promise<boolean>;
  /** Throws `MediaNotFoundError` for an unknown media id. */
  videoBlob(id: string): Promise<Blob>;
  /** A picture whose media is gone keeps nothing, so a late detection cannot resurrect it. */
  putPictureFocus(pictureId: string, focus: StoredFocus): Promise<void>;
  /** The stored focus of each picture asked for; a picture not looked at yet is absent. */
  pictureFocus(pictureIds: readonly string[]): Promise<ReadonlyMap<string, StoredFocus>>;
  /** A track whose media is gone keeps nothing, so a late detection cannot resurrect it. */
  putMusicBeats(musicId: string, beats: MusicBeats): Promise<void>;
  /** The stored beats of a track; `undefined` while it was not listened to yet. */
  musicBeats(musicId: string): Promise<MusicBeats | undefined>;
  /** A track whose media is gone keeps nothing, so a late measurement cannot resurrect it. */
  putMusicLoudness(musicId: string, loudness: MusicLoudness): Promise<void>;
  /** The stored loudness of a track; `undefined` while it was not measured yet (played unlevelled). */
  musicLoudness(musicId: string): Promise<MusicLoudness | undefined>;
  /** The bytes the slideshow's pictures (both renditions), music and videos take; missing media counts 0. */
  mediaBytes(slideshow: StoredSlideshow): Promise<number>;
  /** Spares unreferenced media from clean-up in any tab; the first claim sets `startedAt`. */
  claimMedia(claimId: string, startedAt: Date, mediaId: string): Promise<void>;
  /** Says what a running import fills and how far it got; does nothing once its claim is released. */
  noteImport(claimId: string, note: ImportNote): Promise<void>;
  listClaims(): Promise<readonly MediaClaim[]>;
  /** The import was created or discarded, the removal undone or final: its media is spared no longer. */
  releaseClaim(claimId: string): Promise<void>;
  /** Claims older than `CLAIM_SPARED_FOR_MS` are taken for crashed and forgotten. */
  deleteUnreferencedMedia(now: Date): Promise<void>;
}

/** What the library, editors, player and exports need; the server's store has it too. */
export type SlideshowStore = Pick<
  LibraryStore,
  | "listSlideshows"
  | "getSlideshow"
  | "updateSlideshow"
  | "updateSlideshowWith"
  | "deleteSlideshow"
  | "pictureBlob"
  | "playbackPictureBlob"
  | "thumbnailBlob"
  | "musicBlob"
  | "pictureFocus"
  | "putPictureFocus"
>;

/** How long a claim spares its media; a tab that crashed never releases its claims. */
export const CLAIM_SPARED_FOR_MS = 24 * 60 * 60 * 1000;

/** What a running import of a created slideshow notes in its claim. */
export interface ImportNote {
  readonly slideshowId: string;
  /** The chosen pictures and videos, without those skipped so far. */
  readonly expectedCount: number;
  /** How many of them the slideshow holds. */
  readonly arrivedCount: number;
}

/** The stored record of a claim: an import in progress or an undoable removal. */
export interface MediaClaim extends Partial<ImportNote> {
  readonly id: string;
  /** ISO 8601. */
  readonly startedAt: string;
  readonly mediaIds: readonly string[];
}

export class SlideshowNotFoundError extends Error {
  constructor(readonly slideshowId: string) {
    super(`no slideshow with id "${slideshowId}" is stored on this device`);
    this.name = "SlideshowNotFoundError";
  }
}

/** An update was based on an older revision than the stored one: another device or window saved since. */
export class SlideshowChangedError extends Error {
  constructor(readonly current: StoredSlideshow) {
    super(
      `slideshow "${current.id}" changed in another window or on another device; the edit was not applied`,
    );
    this.name = "SlideshowChangedError";
  }
}

/** Media a store was asked for but does not hold. */
export class MediaNotFoundError extends Error {
  constructor(readonly mediaId: string) {
    super(`no media with id "${mediaId}" is stored on this device`);
    this.name = "MediaNotFoundError";
  }
}
