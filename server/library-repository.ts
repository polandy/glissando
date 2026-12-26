import type { MusicBeats } from "../src/beats/music-beats";
import type { MusicLoudness } from "../src/loudness/measure-loudness";
import type { StoredFocus } from "../src/library/picture-focus";
import type { ServerDocument } from "../src/server-library/server-document";
import type { SlideshowKind } from "../src/server-library/slideshow-kind";

/** What a `putPictureFocus` did: replaced the stored focus, or kept a newer one already there. */
export type PutPictureFocusOutcome = "stored" | "newerKept";

/** SQLite in the data volume, or memory in tests; times are epoch ms from the service's clock. */

export interface SlideshowRecord {
  readonly id: string;
  readonly revision: number;
  readonly createdAt: number;
  readonly kind: SlideshowKind;
  readonly document: ServerDocument;
}

export interface MusicRecord {
  readonly id: string;
  readonly contentType: string;
  /** Hex SHA-256 of the content, the name of its file (ADR-0065). */
  readonly hash: string;
  readonly size: number;
  readonly uploadedAt: number;
}

/** A slideshow's share link (`docs/dev/SHARE_LINK.md`); at most one per slideshow. */
export interface ShareLink {
  readonly token: string;
  readonly createdAt: number;
  /** When the link stops working, in ms; none when it never does. */
  readonly expiresAt?: number;
  /** The start, in ms, of the UTC day the link was last opened; none when no opening was noted. */
  readonly lastOpenedDay?: number;
}

/** A link copy that has a link, as the list of links reads it (ADR-0070). */
export interface LinkCopyWithLink {
  readonly id: string;
  readonly document: ServerDocument;
  /** The sizes of its picture files, added up. */
  readonly pictureBytes: number;
  readonly share: ShareLink;
}

/** A picture file a slideshow keeps for a link (ADR-0070). */
export interface PictureRecord {
  readonly slideshowId: string;
  /** Hex SHA-256 of the bytes, the name of its file. */
  readonly sha256: string;
  /** The file's size. */
  readonly bytes: number;
  readonly createdAt: number;
}

/** Before which times, in ms, a link copy is outdated. */
export interface LinkCopyDeadlines {
  readonly createdBefore: number;
  readonly expiredBefore: number;
}

export interface LibraryRepository {
  /** Runs `work` as one transaction: every write it makes, or none when it throws. */
  inTransaction<Result>(work: () => Result): Result;
  /** Without the link copies; newest `createdAt` first, of two created at the same time the later. */
  listSlideshows(): SlideshowRecord[];
  findSlideshow(id: string): SlideshowRecord | undefined;
  insertSlideshow(record: SlideshowRecord): void;
  /** Replaces the document and revision of the slideshow `id`, which exists. */
  updateSlideshow(id: string, revision: number, document: ServerDocument): void;
  /** Deletes the slideshow `id`, its share link and its picture rows. */
  deleteSlideshow(id: string): void;
  /** Gives the slideshow `id`, which exists and has no share link, the share link `link`. */
  share(id: string, link: Omit<ShareLink, "lastOpenedDay">): void;
  /**
   * Ends the share link of the slideshow `id`, which exists and has one, at `expiresAt`,
   * or never when that is `undefined`.
   */
  changeShareExpiry(id: string, expiresAt: number | undefined): void;
  /** Deletes the share link of the slideshow `id`, if it has one. */
  unshare(id: string): void;
  shareOf(id: string): ShareLink | undefined;
  /**
   * Notes that the share link of the slideshow `id` was opened on the UTC day that starts at `day`;
   * writes, and answers true, only when that day is not the one noted.
   */
  noteShareOpened(id: string, day: number): boolean;
  /** When this library began to note the days links are opened, in ms. */
  opensRecordedSince(): number;
  /** The slideshow whose share link has `token`, if one has. */
  slideshowByShareToken(token: string): SlideshowRecord | undefined;
  findMusic(id: string): MusicRecord | undefined;
  /** The file is the caller's; the legacy `bytes` column is left empty (ADR-0065). */
  insertMusic(record: MusicRecord): void;
  /** How many music rows name the file `hash`. */
  countMusicWithHash(hash: string): number;
  /** Deletes the music `id` and the beats and loudness found for it, if any. */
  deleteMusic(id: string): void;
  /** The beats found for the music `id`, or `undefined` while no device has listened yet. */
  findMusicBeats(id: string): MusicBeats | undefined;
  /** Replaces the beats found for the music `id` (two devices may race; same detector, same answer). */
  putMusicBeats(id: string, beats: MusicBeats): void;
  /** The loudness measured for the music `id`, or `undefined` while not measured yet. */
  findMusicLoudness(id: string): MusicLoudness | undefined;
  /** Replaces the loudness measured for the music `id` (two devices may race; same pass, same answer). */
  putMusicLoudness(id: string, loudness: MusicLoudness): void;
  /** Whether a slideshow's document names the music `id`. */
  isMusicReferenced(id: string): boolean;
  /** Restarts music `id`'s grace period at `time`, so dropped music lives like a fresh upload. */
  restartMusicGrace(id: string, time: number): void;
  /** The ids of music no slideshow names, uploaded (or its grace restarted) before `time`. */
  unreferencedMusicUploadedBefore(time: number): string[];
  /** The stored focus of each picture asset id in `assetIds` that has one (ADR-0041). */
  findPictureFocus(assetIds: readonly string[]): ReadonlyMap<string, StoredFocus>;
  /** Replaces when the stored detector is at most the new one, keeps the newer one otherwise. */
  putPictureFocus(id: string, stored: StoredFocus, foundAt: number): PutPictureFocusOutcome;
  /** Whether a slideshow's document names the picture asset `id`. */
  isPictureReferenced(id: string): boolean;
  /** Deletes the stored focus of the picture asset `id`, if any. */
  deletePictureFocus(id: string): void;
  /**
   * The ids of the link copies without a link created before `createdBefore`, and of those whose
   * link expired before `expiredBefore`; never an ordinary slideshow.
   */
  outdatedLinkCopies(deadlines: LinkCopyDeadlines): string[];
  /** The link copies that have a link, expired or not; newest link first, of two alike the later. */
  linkCopiesWithLink(): LinkCopyWithLink[];
  /** The slideshow's picture files, by hash. */
  listPictures(slideshowId: string): PictureRecord[];
  findPicture(slideshowId: string, sha256: string): PictureRecord | undefined;
  /** For a slideshow that exists and has no picture `sha256` yet. */
  insertPicture(record: PictureRecord): void;
  deletePicture(slideshowId: string, sha256: string): void;
  /** The sizes of the slideshow's picture files, added up. */
  pictureBytesOf(slideshowId: string): number;
}
