import { claimsAt, referencedMediaIds } from "./slideshow-queries";
import type { MediaClaim } from "./library-store";
import type { StoredSlideshow } from "./stored-slideshow";
import { mediaByteSize, type StoredMedia, type StoredPictureMedia } from "./indexeddb-records";
import {
  IMPORTS,
  MEDIA_KEYED_STORES,
  MUSIC,
  PICTURES,
  SLIDESHOWS,
  VIDEOS,
  type StoreName,
} from "./indexeddb-schema";

/** The stores `deleteUnreferenced` reads and writes in its one transaction. */
export const CLEAN_UP_STORES: StoreName[] = [SLIDESHOWS, IMPORTS, ...MEDIA_KEYED_STORES];

/** `total` is complete once `transaction` is. */
export function measureMediaBytes(
  transaction: IDBTransaction,
  slideshow: StoredSlideshow,
): { total: number } {
  const bytes = { total: 0 };
  const measure = (name: StoreName, id: string, size: (media: unknown) => number): void => {
    const request = transaction.objectStore(name).get(id);
    request.onsuccess = () => {
      bytes.total += request.result === undefined ? 0 : size(request.result);
    };
  };
  for (const picture of slideshow.pictures) {
    if (picture.video !== undefined) {
      measure(VIDEOS, picture.video.mediaId, (media) => mediaByteSize(media as StoredMedia));
    }
    measure(PICTURES, picture.id, (media) => {
      const { display, thumbnail } = media as StoredPictureMedia;
      return mediaByteSize(display) + mediaByteSize(thumbnail);
    });
  }
  for (const song of slideshow.songs) {
    measure(MUSIC, song.id, (media) => mediaByteSize(media as StoredMedia));
  }
  return bytes;
}

/** Spares media a live claim holds, and deletes the stale claims. */
export function deleteUnreferenced(transaction: IDBTransaction, now: Date): void {
  const slideshows = transaction.objectStore(SLIDESHOWS).getAll();
  const importStore = transaction.objectStore(IMPORTS);
  const imports = importStore.getAll();
  imports.onsuccess = () => {
    const referenced = referencedMediaIds(slideshows.result as StoredSlideshow[]);
    const { sparedMediaIds, staleClaimIds } = claimsAt(imports.result as MediaClaim[], now);
    staleClaimIds.forEach((id) => importStore.delete(id));
    // Focus, beats and loudness are media too: one kept for media that went goes with it.
    for (const name of MEDIA_KEYED_STORES) {
      const media = transaction.objectStore(name);
      const keys = media.getAllKeys();
      keys.onsuccess = () => {
        for (const key of keys.result) {
          if (typeof key === "string" && !referenced.has(key) && !sparedMediaIds.has(key)) {
            media.delete(key);
          }
        }
      };
    }
  };
}
