import {
  claimsAt,
  mediaOnlyIn,
  newestFirst,
  referencedMediaIds,
  withClaimedMedia,
  withImportNote,
} from "../slideshow-queries";
import type { ImportNote, LibraryStore, MediaClaim, PictureBlobs } from "../library-store";
import { MediaNotFoundError, SlideshowNotFoundError } from "../library-store";
import type { StoredSlideshow } from "../stored-slideshow";
import type { MusicBeats } from "../../beats";
import type { MusicLoudness } from "../../loudness";
import type { StoredFocus } from "../picture-focus";

/** An in-memory `LibraryStore` for tests; holds copies, like a real store, so callers share nothing. */
export class MemoryLibraryStore implements LibraryStore {
  readonly #slideshows = new Map<string, StoredSlideshow>();
  readonly #pictures = new Map<string, PictureBlobs>();
  readonly #music = new Map<string, Blob>();
  readonly #videos = new Map<string, Blob>();
  readonly #imports = new Map<string, MediaClaim>();
  readonly #focus = new Map<string, StoredFocus>();
  readonly #beats = new Map<string, MusicBeats>();
  readonly #loudness = new Map<string, MusicLoudness>();

  putPicture(id: string, blobs: PictureBlobs): Promise<void> {
    this.#pictures.set(id, { display: blobs.display, thumbnail: blobs.thumbnail });
    return Promise.resolve();
  }

  putMusic(id: string, blob: Blob): Promise<void> {
    this.#music.set(id, blob);
    return Promise.resolve();
  }

  putVideo(id: string, blob: Blob): Promise<void> {
    this.#videos.set(id, blob);
    return Promise.resolve();
  }

  saveSlideshow(slideshow: StoredSlideshow): Promise<void> {
    this.#slideshows.set(slideshow.id, structuredClone(slideshow));
    return Promise.resolve();
  }

  updateSlideshow(slideshow: StoredSlideshow): Promise<void> {
    if (!this.#slideshows.has(slideshow.id)) {
      return Promise.reject(new SlideshowNotFoundError(slideshow.id));
    }
    return this.saveSlideshow(slideshow);
  }

  updateSlideshowWith(
    id: string,
    edit: (current: StoredSlideshow) => StoredSlideshow,
  ): Promise<StoredSlideshow> {
    const current = this.#slideshows.get(id);
    if (current === undefined) {
      return Promise.reject(new SlideshowNotFoundError(id));
    }
    try {
      const edited = edit(structuredClone(current));
      this.#slideshows.set(id, structuredClone(edited));
      return Promise.resolve(structuredClone(edited));
    } catch (error) {
      return Promise.reject(error as Error);
    }
  }

  listSlideshows(): Promise<readonly StoredSlideshow[]> {
    return Promise.resolve(
      newestFirst([...this.#slideshows.values()].map((s) => structuredClone(s))),
    );
  }

  getSlideshow(id: string): Promise<StoredSlideshow> {
    const slideshow = this.#slideshows.get(id);
    return slideshow === undefined
      ? Promise.reject(new SlideshowNotFoundError(id))
      : Promise.resolve(structuredClone(slideshow));
  }

  deleteSlideshow(id: string): Promise<void> {
    const deleted = this.#slideshows.get(id);
    if (deleted === undefined) {
      return Promise.reject(new SlideshowNotFoundError(id));
    }
    this.#slideshows.delete(id);
    for (const mediaId of mediaOnlyIn(
      deleted,
      [...this.#slideshows.values()],
      [...this.#imports.values()],
    )) {
      this.#deleteMedia(mediaId);
    }
    return Promise.resolve();
  }

  pictureBlob(id: string): Promise<Blob> {
    return found(id, this.#pictures.get(id)?.display);
  }

  playbackPictureBlob(id: string): Promise<Blob> {
    return found(id, this.#pictures.get(id)?.display);
  }

  thumbnailBlob(id: string): Promise<Blob> {
    return found(id, this.#pictures.get(id)?.thumbnail);
  }

  musicBlob(id: string): Promise<Blob> {
    return found(id, this.#music.get(id));
  }

  hasMusic(id: string): Promise<boolean> {
    return Promise.resolve(this.#music.has(id));
  }

  videoBlob(id: string): Promise<Blob> {
    return found(id, this.#videos.get(id));
  }

  putPictureFocus(pictureId: string, focus: StoredFocus): Promise<void> {
    if (this.#pictures.has(pictureId)) {
      this.#focus.set(pictureId, structuredClone(focus));
    }
    return Promise.resolve();
  }

  pictureFocus(pictureIds: readonly string[]): Promise<ReadonlyMap<string, StoredFocus>> {
    const found = new Map<string, StoredFocus>();
    for (const id of pictureIds) {
      const focus = this.#focus.get(id);
      if (focus !== undefined) {
        found.set(id, structuredClone(focus));
      }
    }
    return Promise.resolve(found);
  }

  putMusicBeats(musicId: string, beats: MusicBeats): Promise<void> {
    if (this.#music.has(musicId)) {
      this.#beats.set(musicId, structuredClone(beats));
    }
    return Promise.resolve();
  }

  musicBeats(musicId: string): Promise<MusicBeats | undefined> {
    const beats = this.#beats.get(musicId);
    return Promise.resolve(beats === undefined ? undefined : structuredClone(beats));
  }

  putMusicLoudness(musicId: string, loudness: MusicLoudness): Promise<void> {
    if (this.#music.has(musicId)) {
      this.#loudness.set(musicId, structuredClone(loudness));
    }
    return Promise.resolve();
  }

  musicLoudness(musicId: string): Promise<MusicLoudness | undefined> {
    const loudness = this.#loudness.get(musicId);
    return Promise.resolve(loudness === undefined ? undefined : structuredClone(loudness));
  }

  mediaBytes(slideshow: StoredSlideshow): Promise<number> {
    let bytes = 0;
    for (const picture of slideshow.pictures) {
      const blobs = this.#pictures.get(picture.id);
      bytes += (blobs?.display.size ?? 0) + (blobs?.thumbnail.size ?? 0);
      bytes +=
        picture.video === undefined ? 0 : (this.#videos.get(picture.video.mediaId)?.size ?? 0);
    }
    for (const song of slideshow.songs) {
      bytes += this.#music.get(song.id)?.size ?? 0;
    }
    return Promise.resolve(bytes);
  }

  claimMedia(claimId: string, startedAt: Date, mediaId: string): Promise<void> {
    const existing = this.#imports.get(claimId);
    this.#imports.set(claimId, withClaimedMedia(existing, claimId, startedAt, mediaId));
    return Promise.resolve();
  }

  noteImport(claimId: string, note: ImportNote): Promise<void> {
    const existing = this.#imports.get(claimId);
    if (existing !== undefined) this.#imports.set(claimId, withImportNote(existing, note));
    return Promise.resolve();
  }

  listClaims(): Promise<readonly MediaClaim[]> {
    return Promise.resolve([...this.#imports.values()]);
  }

  releaseClaim(claimId: string): Promise<void> {
    this.#imports.delete(claimId);
    return Promise.resolve();
  }

  deleteUnreferencedMedia(now: Date): Promise<void> {
    const referenced = referencedMediaIds([...this.#slideshows.values()]);
    const { sparedMediaIds, staleClaimIds } = claimsAt([...this.#imports.values()], now);
    staleClaimIds.forEach((id) => this.#imports.delete(id));
    // Focus, beats and loudness are media too: one kept for media that went goes with it.
    const mediaIds = [
      this.#pictures,
      this.#music,
      this.#videos,
      this.#focus,
      this.#beats,
      this.#loudness,
    ].flatMap((media) => [...media.keys()]);
    for (const id of mediaIds) {
      if (!referenced.has(id) && !sparedMediaIds.has(id)) {
        this.#deleteMedia(id);
      }
    }
    return Promise.resolve();
  }

  #deleteMedia(id: string): void {
    this.#pictures.delete(id);
    this.#focus.delete(id);
    this.#music.delete(id);
    this.#videos.delete(id);
    this.#beats.delete(id);
    this.#loudness.delete(id);
  }
}

function found(id: string, blob: Blob | undefined): Promise<Blob> {
  return blob === undefined ? Promise.reject(new MediaNotFoundError(id)) : Promise.resolve(blob);
}
