/** Rewrites every `{bytes, type}` media record as `{blob, type}`, one record per cursor step. */
export function migrateMediaBytesToBlobs(
  transaction: IDBTransaction,
  pictureStore: string,
  mediaStores: readonly string[],
): void {
  rewriteEach(transaction, pictureStore, (value) => {
    const { display, thumbnail } = value as { display: unknown; thumbnail: unknown };
    return { display: asBlobShape(display), thumbnail: asBlobShape(thumbnail) };
  });
  for (const store of mediaStores) rewriteEach(transaction, store, asBlobShape);
}

function asBlobShape(value: unknown): unknown {
  if (typeof value !== "object" || value === null)
    throw new Error("a stored media record is not an object");
  if ("blob" in value) return value;
  const { bytes, type } = value as { bytes?: unknown; type?: unknown };
  if (!(bytes instanceof ArrayBuffer) || typeof type !== "string") {
    throw new Error("a stored media record has neither bytes nor a blob");
  }
  return { blob: new Blob([bytes], { type }), type };
}

function rewriteEach(
  transaction: IDBTransaction,
  storeName: string,
  rewrite: (value: unknown) => unknown,
): void {
  const request = transaction.objectStore(storeName).openCursor();
  request.onsuccess = () => {
    const cursor = request.result;
    if (cursor === null) return;
    try {
      cursor.update(rewrite(cursor.value));
    } catch {
      // An unrecognised record rolls the whole upgrade back; the open then fails.
      transaction.abort();
      return;
    }
    cursor.continue();
  };
}
