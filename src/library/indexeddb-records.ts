/** How media sits in the IndexedDB object stores, and the request plumbing around it. */

/** Bytes, not a Blob: WebKit refuses Blobs in IndexedDB in private browsing. */
export interface StoredMedia {
  readonly bytes: ArrayBuffer;
  readonly type: string;
}

export interface StoredPictureMedia {
  readonly display: StoredMedia;
  readonly thumbnail: StoredMedia;
}

export async function toStoredMedia(blob: Blob): Promise<StoredMedia> {
  return { bytes: await blob.arrayBuffer(), type: blob.type };
}

export function toBlob(media: StoredMedia): Blob {
  return new Blob([media.bytes], { type: media.type });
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
