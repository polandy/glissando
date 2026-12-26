import { mediaOnlyIn, newestFirst, withClaimedMedia, withImportNote } from "./slideshow-queries";
import type { ImportNote, LibraryStore, MediaClaim, PictureBlobs } from "./library-store";
import { MediaNotFoundError, SlideshowNotFoundError } from "./library-store";
import type { StoredSlideshow } from "./stored-slideshow";
import {
  completed,
  requestResult,
  toBlob,
  toStoredMedia,
  type StoredMedia,
  type StoredPictureMedia,
} from "./indexeddb-records";
import {
  BEATS,
  FOCUS,
  IMPORTS,
  MEDIA_KEYED_STORES,
  LOUDNESS,
  MUSIC,
  PICTURES,
  SLIDESHOWS,
  VIDEOS,
  type StoreName,
} from "./indexeddb-schema";
import { SlideshowRecordEdits } from "./indexeddb-edit";
import { CLEAN_UP_STORES, deleteUnreferenced, measureMediaBytes } from "./indexeddb-media";
import type { MusicBeats } from "../beats";
import type { MusicLoudness } from "../loudness";
import type { StoredFocus } from "./picture-focus";

export { LIBRARY_DATABASE_NAME } from "./indexeddb-schema";

type SlideshowEdit = (current: StoredSlideshow) => StoredSlideshow;

/** A `LibraryStore` over IndexedDB: slideshow records keyed by id, media blobs keyed by media id. */
export class IndexedDbLibraryStore implements LibraryStore {
  readonly #database: IDBDatabase;
  readonly #storeBlobs: boolean;
  readonly #edits = new SlideshowRecordEdits();

  /** `storeBlobs` writes media as Blobs; false writes bytes, for browsers that refuse Blobs. */
  constructor(
    database: IDBDatabase,
    onNewerVersion: () => void = () => undefined,
    storeBlobs = true,
  ) {
    this.#database = database;
    this.#storeBlobs = storeBlobs;
    // Another tab upgrading the schema must not stay blocked behind this connection.
    database.onversionchange = () => {
      database.close();
      onNewerVersion();
    };
  }

  close(): void {
    this.#database.close();
  }

  async putPicture(id: string, blobs: PictureBlobs): Promise<void> {
    const record: StoredPictureMedia = {
      display: await toStoredMedia(blobs.display, this.#storeBlobs),
      thumbnail: await toStoredMedia(blobs.thumbnail, this.#storeBlobs),
    };
    return this.#write([PICTURES], (transaction) => {
      transaction.objectStore(PICTURES).put(record, id);
    });
  }

  async putMusic(id: string, blob: Blob): Promise<void> {
    const record = await toStoredMedia(blob, this.#storeBlobs);
    return this.#write([MUSIC], (transaction) => {
      transaction.objectStore(MUSIC).put(record, id);
    });
  }

  async putVideo(id: string, blob: Blob): Promise<void> {
    const record = await toStoredMedia(blob, this.#storeBlobs);
    return this.#write([VIDEOS], (transaction) => {
      transaction.objectStore(VIDEOS).put(record, id);
    });
  }

  saveSlideshow(slideshow: StoredSlideshow): Promise<void> {
    return this.#write([SLIDESHOWS], (transaction) => {
      transaction.objectStore(SLIDESHOWS).put(slideshow);
    });
  }

  updateSlideshow(slideshow: StoredSlideshow): Promise<void> {
    return this.#edits.update(this.#database, slideshow);
  }

  updateSlideshowWith(id: string, edit: SlideshowEdit): Promise<StoredSlideshow> {
    return this.#edits.edit(this.#database, id, edit);
  }

  async listSlideshows(): Promise<readonly StoredSlideshow[]> {
    const all = await this.#read(SLIDESHOWS, (store) => store.getAll());
    return newestFirst(all as StoredSlideshow[]);
  }

  async getSlideshow(id: string): Promise<StoredSlideshow> {
    const slideshow = await this.#read(SLIDESHOWS, (store) => store.get(id));
    if (slideshow === undefined) throw new SlideshowNotFoundError(id);
    return slideshow as StoredSlideshow;
  }

  /** Reads the other records and deletes in one transaction, so a concurrent save cannot interleave. */
  deleteSlideshow(id: string): Promise<void> {
    let found = true;
    const deleted = this.#update([SLIDESHOWS, IMPORTS, ...MEDIA_KEYED_STORES], (transaction) => {
      const slideshows = transaction.objectStore(SLIDESHOWS);
      const all = slideshows.getAll();
      const claims = transaction.objectStore(IMPORTS).getAll();
      claims.onsuccess = () => {
        const records = all.result as StoredSlideshow[];
        const record = records.find((slideshow) => slideshow.id === id);
        if (record === undefined) {
          found = false;
          return;
        }
        slideshows.delete(id);
        const held = claims.result as MediaClaim[]; // cast: the store holds only claims
        for (const mediaId of mediaOnlyIn(record, records, held)) {
          for (const name of MEDIA_KEYED_STORES) {
            transaction.objectStore(name).delete(mediaId);
          }
        }
        // The last request is placed: commit before a reload can abort the deletion.
        transaction.commit();
      };
    });
    return deleted.then(() => {
      if (!found) throw new SlideshowNotFoundError(id);
    });
  }

  async pictureBlob(id: string): Promise<Blob> {
    return toBlob((await this.#picture(id)).display);
  }

  /** The display rendition: a picture on the device plays as it was stored. */
  async playbackPictureBlob(id: string): Promise<Blob> {
    return toBlob((await this.#picture(id)).display);
  }

  async thumbnailBlob(id: string): Promise<Blob> {
    return toBlob((await this.#picture(id)).thumbnail);
  }

  async musicBlob(id: string): Promise<Blob> {
    const media = await this.#read(MUSIC, (store) => store.get(id));
    if (media === undefined) throw new MediaNotFoundError(id);
    return toBlob(media as StoredMedia);
  }

  async hasMusic(id: string): Promise<boolean> {
    const key = await this.#read(MUSIC, (store) => store.getKey(id));
    return key !== undefined;
  }

  async videoBlob(id: string): Promise<Blob> {
    const media = await this.#read(VIDEOS, (store) => store.get(id));
    if (media === undefined) throw new MediaNotFoundError(id);
    return toBlob(media as StoredMedia);
  }

  /** Checks for the media and writes in one transaction, so a concurrent deletion cannot interleave. */
  putPictureFocus(pictureId: string, focus: StoredFocus): Promise<void> {
    return this.#putBesideMedia(PICTURES, FOCUS, pictureId, focus);
  }

  pictureFocus(pictureIds: readonly string[]): Promise<ReadonlyMap<string, StoredFocus>> {
    const transaction = this.#database.transaction(FOCUS, "readonly");
    const store = transaction.objectStore(FOCUS);
    const found = new Map<string, StoredFocus>();
    for (const id of pictureIds) {
      const request = store.get(id);
      request.onsuccess = () => {
        if (request.result !== undefined) {
          found.set(id, request.result as StoredFocus);
        }
      };
    }
    return completed(transaction, () => found, "reading the pictures' focus");
  }

  /** Checks for the media and writes in one transaction, so a concurrent deletion cannot interleave. */
  putMusicBeats(musicId: string, beats: MusicBeats): Promise<void> {
    return this.#putBesideMedia(MUSIC, BEATS, musicId, beats);
  }

  async musicBeats(musicId: string): Promise<MusicBeats | undefined> {
    return (await this.#read(BEATS, (store) => store.get(musicId))) as MusicBeats | undefined;
  }

  /** Checks for the media and writes in one transaction, so a concurrent deletion cannot interleave. */
  putMusicLoudness(musicId: string, loudness: MusicLoudness): Promise<void> {
    return this.#putBesideMedia(MUSIC, LOUDNESS, musicId, loudness);
  }

  async musicLoudness(musicId: string): Promise<MusicLoudness | undefined> {
    return (await this.#read(LOUDNESS, (store) => store.get(musicId))) as MusicLoudness | undefined;
  }

  /** One read-only transaction; each record is dropped once measured, so memory stays bounded. */
  mediaBytes(slideshow: StoredSlideshow): Promise<number> {
    const transaction = this.#database.transaction([PICTURES, MUSIC, VIDEOS], "readonly");
    const bytes = measureMediaBytes(transaction, slideshow);
    return completed(transaction, () => bytes.total, "measuring the media");
  }

  claimMedia(claimId: string, startedAt: Date, mediaId: string): Promise<void> {
    return this.#update([IMPORTS], (transaction) => {
      const imports = transaction.objectStore(IMPORTS);
      const existing = imports.get(claimId);
      existing.onsuccess = () => {
        const record = existing.result as MediaClaim | undefined;
        imports.put(withClaimedMedia(record, claimId, startedAt, mediaId));
      };
    });
  }

  noteImport(claimId: string, note: ImportNote): Promise<void> {
    return this.#update([IMPORTS], (transaction) => {
      const imports = transaction.objectStore(IMPORTS);
      const existing = imports.get(claimId);
      existing.onsuccess = () => {
        const record = existing.result as MediaClaim | undefined; // cast: the store holds only claims
        if (record !== undefined) imports.put(withImportNote(record, note));
      };
    });
  }

  async listClaims(): Promise<readonly MediaClaim[]> {
    return (await this.#read(IMPORTS, (store) => store.getAll())) as MediaClaim[]; // cast: the store holds only claims
  }

  releaseClaim(claimId: string): Promise<void> {
    return this.#write([IMPORTS], (transaction) => {
      transaction.objectStore(IMPORTS).delete(claimId);
    });
  }

  /** One transaction, so a concurrent save or claim cannot interleave. */
  deleteUnreferencedMedia(now: Date): Promise<void> {
    return this.#update(CLEAN_UP_STORES, (transaction) => deleteUnreferenced(transaction, now));
  }

  async #picture(id: string): Promise<StoredPictureMedia> {
    const media = await this.#read(PICTURES, (store) => store.get(id));
    if (media === undefined) throw new MediaNotFoundError(id);
    return media as StoredPictureMedia;
  }

  #read(name: StoreName, query: (store: IDBObjectStore) => IDBRequest): Promise<unknown> {
    const request = query(this.#database.transaction(name, "readonly").objectStore(name));
    return requestResult(request);
  }

  /** Writes `value` under `mediaId` in `valueStore`, only once `mediaStore` still has that media. */
  #putBesideMedia(
    mediaStore: StoreName,
    valueStore: StoreName,
    mediaId: string,
    value: unknown,
  ): Promise<void> {
    return this.#update([mediaStore, valueStore], (transaction) => {
      const media = transaction.objectStore(mediaStore).getKey(mediaId);
      media.onsuccess = () => {
        if (media.result !== undefined) {
          transaction.objectStore(valueStore).put(value, mediaId);
          transaction.commit();
        }
      };
    });
  }

  /** Committed at once: Chromium aborts a transaction still open on unload, losing the edit. */
  #write(names: StoreName[], work: (transaction: IDBTransaction) => void): Promise<void> {
    return this.#transact(names, (transaction) => {
      work(transaction);
      transaction.commit();
    });
  }

  /** Writes that read first; the transaction commits once its last request callback has run. */
  #update(names: StoreName[], work: (transaction: IDBTransaction) => void): Promise<void> {
    return this.#transact(names, work);
  }

  /** Resolves once the transaction has committed; rejects with its error (e.g. QuotaExceededError). */
  #transact(names: StoreName[], work: (transaction: IDBTransaction) => void): Promise<void> {
    const transaction = this.#database.transaction(names, "readwrite");
    const committed = completed(transaction, () => undefined, `the write to ${names.join(", ")}`);
    work(transaction);
    return committed;
  }
}
