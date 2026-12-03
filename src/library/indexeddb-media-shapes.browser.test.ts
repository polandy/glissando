import { describe, expect, it } from "vitest";
import { LIBRARY_DATABASE_NAME } from "./indexeddb-store";
import { mediaByteSize, toBlob, type StoredMedia } from "./indexeddb-records";

// A generated 1x1 GIF, no photo involved.
const PIXEL = Uint8Array.from([
  0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x01, 0x00, 0x01, 0x00, 0x80, 0x00, 0x00, 0xff, 0xff, 0xff,
  0x00, 0x00, 0x00, 0x21, 0xf9, 0x04, 0x01, 0x00, 0x00, 0x00, 0x00, 0x2c, 0x00, 0x00, 0x00, 0x00,
  0x01, 0x00, 0x01, 0x00, 0x00, 0x02, 0x02, 0x44, 0x01, 0x00, 0x3b,
]);
const TYPE = "image/gif";
const BYTES_SHAPE: StoredMedia = { bytes: PIXEL.slice().buffer, type: TYPE };
const BLOB_SHAPE: StoredMedia = { blob: new Blob([PIXEL], { type: TYPE }), type: TYPE };

/** Stores `media` in a throwaway database and reads it back. */
async function roundTrip(media: StoredMedia): Promise<StoredMedia> {
  const name = `${LIBRARY_DATABASE_NAME}-shapes-${crypto.randomUUID()}`;
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name);
    request.onupgradeneeded = () => request.result.createObjectStore("media");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("open failed"));
  });
  const transaction = database.transaction("media", "readwrite");
  transaction.objectStore("media").put(media, "a");
  const read = transaction.objectStore("media").get("a");
  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("transaction failed"));
  });
  database.close();
  indexedDB.deleteDatabase(name);
  return read.result as StoredMedia;
}

async function expectPixel(media: StoredMedia): Promise<void> {
  const blob = toBlob(media);
  expect(blob.type).toBe(TYPE);
  expect(new Uint8Array(await blob.arrayBuffer())).toEqual(PIXEL);
  expect(mediaByteSize(media)).toBe(PIXEL.byteLength);
}

describe("StoredMedia shapes", () => {
  it("reads the bytes shape as a Blob of the same size", () => expectPixel(BYTES_SHAPE));

  it("reads the blob shape as a Blob of the same size", () => expectPixel(BLOB_SHAPE));

  // WebKit refuses Blobs in IndexedDB, so only the bytes shape is stored in the test.
  it("reads the bytes shape back from IndexedDB identically", async () =>
    expectPixel(await roundTrip(BYTES_SHAPE)));
});
