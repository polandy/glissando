import { describe, expect, it } from "vitest";
import { probeBlobStorage } from "./indexeddb-blob-probe";
import { openLibraryStore } from "./indexeddb-open";
import { IndexedDbLibraryStore, LIBRARY_DATABASE_NAME } from "./indexeddb-store";
import type { StoredMedia } from "./indexeddb-records";

async function rawMusic(id: string): Promise<StoredMedia> {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(LIBRARY_DATABASE_NAME);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("open failed"));
  });
  const request = database.transaction("music").objectStore("music").get(id);
  const value = await new Promise<StoredMedia>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result as StoredMedia);
    request.onerror = () => reject(request.error ?? new Error("read failed"));
  });
  database.close();
  return value;
}

describe("Blob storage probe", () => {
  it("answers in a real browser without leaving its database behind", async () => {
    const before = (await indexedDB.databases()).length;
    expect(typeof (await probeBlobStorage(indexedDB))).toBe("boolean");
    expect((await indexedDB.databases()).length).toBe(before);
  });

  it("finds Blobs unstorable when the throwaway database cannot be opened", async () => {
    const refusing = {
      open: () => {
        throw new DOMException("private mode", "InvalidStateError");
      },
      deleteDatabase: () => undefined,
    } as unknown as IDBFactory;
    expect(await probeBlobStorage(refusing)).toBe(false);
  });
});

describe("IndexedDbLibraryStore media shape", () => {
  it("writes media as a Blob where the probe passes", async ({ skip }) => {
    skip(!(await probeBlobStorage(indexedDB)), "this engine keeps the bytes shape");
    indexedDB.deleteDatabase(LIBRARY_DATABASE_NAME);
    const store = await openLibraryStore(indexedDB);
    await store.putMusic("m1", new Blob(["song"], { type: "audio/mpeg" }));
    store.close();
    const stored = await rawMusic("m1");
    expect("blob" in stored && !("bytes" in stored)).toBe(true);
    indexedDB.deleteDatabase(LIBRARY_DATABASE_NAME);
  });

  it("writes bytes where Blobs are unavailable", async () => {
    indexedDB.deleteDatabase(LIBRARY_DATABASE_NAME);
    (await openLibraryStore(indexedDB)).close();
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(LIBRARY_DATABASE_NAME);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error("open failed"));
    });
    const store = new IndexedDbLibraryStore(database, () => undefined, false);
    await store.putMusic("m1", new Blob(["song"], { type: "audio/mpeg" }));
    store.close();
    const stored = await rawMusic("m1");
    expect("bytes" in stored && !("blob" in stored)).toBe(true);
    indexedDB.deleteDatabase(LIBRARY_DATABASE_NAME);
  });
});
