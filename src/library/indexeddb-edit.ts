import { completed } from "./indexeddb-records";
import { SLIDESHOWS } from "./indexeddb-schema";
import { SlideshowChangedError, SlideshowNotFoundError } from "./library-store";
import { OwnRevisions, revisionOf } from "./own-revisions";
import type { StoredSlideshow } from "./stored-slideshow";

/** One store's edits of slideshow records; its own writes, not another tab's, move an edit's base on. */
export class SlideshowRecordEdits {
  readonly #own = new OwnRevisions();

  /** Refused unless `slideshow.revision`, followed through this store's own writes, is the stored one. */
  async update(database: IDBDatabase, slideshow: StoredSlideshow): Promise<void> {
    const { id } = slideshow;
    await this.edit(database, id, (current) => {
      if (revisionOf(current) !== this.#own.latestFrom(id, revisionOf(slideshow))) {
        throw new SlideshowChangedError(current);
      }
      return slideshow;
    });
  }

  /** Raises the revision. */
  async edit(
    database: IDBDatabase,
    id: string,
    edit: (current: StoredSlideshow) => StoredSlideshow,
  ): Promise<StoredSlideshow> {
    const edited = await editSlideshowRecord(database, id, edit);
    const written = revisionOf(edited);
    this.#own.wrote(id, written - 1, written);
    return edited;
  }
}

/** Read and written in one transaction so a write in another tab cannot interleave; raises the revision. */
async function editSlideshowRecord(
  database: IDBDatabase,
  id: string,
  edit: (current: StoredSlideshow) => StoredSlideshow,
): Promise<StoredSlideshow> {
  const outcome: { edited?: StoredSlideshow; editError?: { readonly cause: unknown } } = {};
  const transaction = database.transaction([SLIDESHOWS], "readwrite");
  const committed = completed(transaction, () => undefined, `the edit of slideshow ${id}`);
  const slideshows = transaction.objectStore(SLIDESHOWS);
  const existing = slideshows.get(id);
  existing.onsuccess = () => {
    if (existing.result === undefined) {
      return;
    }
    try {
      const current = existing.result as StoredSlideshow;
      outcome.edited = { ...edit(current), revision: revisionOf(current) + 1 };
    } catch (error) {
      outcome.editError = { cause: error };
      transaction.abort();
      return;
    }
    slideshows.put(outcome.edited);
    // The last request is placed: commit before a reload can abort the edit.
    transaction.commit();
  };
  await committed.catch((error: unknown) => {
    if (outcome.editError === undefined) {
      throw error;
    }
  });
  if (outcome.editError !== undefined) {
    throw outcome.editError.cause;
  }
  if (outcome.edited === undefined) {
    throw new SlideshowNotFoundError(id);
  }
  return outcome.edited;
}
