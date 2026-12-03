/** How media sits in the IndexedDB object stores, and the request plumbing around it. */

/** Written as a Blob, or as bytes where the browser refuses Blobs (WebKit private browsing); readers accept both. */
export type StoredMedia = StoredMediaBytes | StoredMediaBlob;

export interface StoredMediaBytes {
  readonly bytes: ArrayBuffer;
  readonly type: string;
}

export interface StoredMediaBlob {
  readonly blob: Blob;
  readonly type: string;
}

export interface StoredPictureMedia {
  readonly display: StoredMedia;
  readonly thumbnail: StoredMedia;
}

export async function toStoredMedia(blob: Blob, asBlob: boolean): Promise<StoredMedia> {
  return asBlob ? { blob, type: blob.type } : { bytes: await blob.arrayBuffer(), type: blob.type };
}

export function toBlob(media: StoredMedia): Blob {
  return "blob" in media ? media.blob : new Blob([media.bytes], { type: media.type });
}

export function mediaByteSize(media: StoredMedia): number {
  return "blob" in media ? media.blob.size : media.bytes.byteLength;
}

export function requestResult(request: IDBRequest): Promise<unknown> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("an IndexedDB request failed"));
  });
}

/** Resolves with `result()` once the transaction has committed; rejects with its error. */
export function completed<T>(
  transaction: IDBTransaction,
  result: () => T,
  what: string,
): Promise<T> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve(result());
    transaction.onabort = () => reject(transaction.error ?? new Error(`${what} was aborted`));
  });
}
