import { describe, expect, it } from "vitest";
import { probeBlobStorage } from "./indexeddb-blob-probe";
import { toBlob, type StoredMedia } from "./indexeddb-records";
import { openLibraryStore } from "./indexeddb-open";
import {
  LIBRARY_DATABASE_NAME,
  OLDEST_MIGRATABLE_SCHEMA_VERSION,
  SCHEMA_VERSION,
  type SchemaChain,
  UnmigratableLibraryError,
  upgradeLibraryDatabase,
} from "./indexeddb-schema";

function deleteLibraryDatabase(): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(LIBRARY_DATABASE_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error ?? new Error("deleting the database failed"));
  });
}

/** Opens the library database at `version`, running `upgrade` if that version is new to it. */
function openAt(
  version: number | undefined,
  upgrade: (transaction: IDBTransaction, oldVersion: number) => void = () => undefined,
): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(LIBRARY_DATABASE_NAME, version);
    request.onupgradeneeded = (event) => {
      if (request.transaction !== null) upgrade(request.transaction, event.oldVersion);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("opening the database failed"));
  });
}

function putAll(database: IDBDatabase, records: Record<string, [unknown, string?][]>) {
  return new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(Object.keys(records), "readwrite");
    for (const [store, values] of Object.entries(records)) {
      for (const [value, key] of values) transaction.objectStore(store).put(value, key);
    }
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("writing failed"));
  });
}

function getAll(database: IDBDatabase, store: string): Promise<unknown[]> {
  return new Promise((resolve, reject) => {
    const request = database.transaction(store, "readonly").objectStore(store).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("reading failed"));
  });
}

/** A library at the current schema version, holding a slideshow and its picture. */
async function currentLibraryWithRecords(): Promise<void> {
  await deleteLibraryDatabase();
  (await openLibraryStore(indexedDB)).close();
  const database = await openAt(SCHEMA_VERSION);
  await putAll(database, {
    slideshows: [[{ id: "show-1", title: "Sommer am See" }]],
    pictures: [[{ display: "d" }, "picture-1"]],
  });
  database.close();
}

/** A step that records its `name` in `ran` and marks every slideshow record with it. */
function markSlideshows(name: string, ran: string[]) {
  return (transaction: IDBTransaction) => {
    ran.push(name);
    const cursorRequest = transaction.objectStore("slideshows").openCursor();
    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result;
      if (cursor === null) return;
      cursor.update({ ...(cursor.value as object), mark: name });
      cursor.continue();
    };
  };
}

describe("upgradeLibraryDatabase", () => {
  it("runs only the steps after a library's version and keeps every record", async () => {
    await currentLibraryWithRecords();
    const ran: string[] = [];
    const chain: SchemaChain = {
      oldest: SCHEMA_VERSION - 1,
      steps: [markSlideshows("to current", ran), markSlideshows("to next", ran)],
    };

    const database = await openAt(SCHEMA_VERSION + 1, (transaction, oldVersion) =>
      upgradeLibraryDatabase(transaction, oldVersion, chain),
    );
    try {
      expect(ran).toEqual(["to next"]);
      expect(await getAll(database, "slideshows")).toEqual([
        { id: "show-1", title: "Sommer am See", mark: "to next" },
      ]);
      expect(await getAll(database, "pictures")).toEqual([{ display: "d" }]);
    } finally {
      database.close();
      await deleteLibraryDatabase();
    }
  });
});

describe("openLibraryStore on a library too old to migrate", () => {
  it("refuses a library older than the oldest migratable version and leaves it as it was", async () => {
    const tooOld = OLDEST_MIGRATABLE_SCHEMA_VERSION - 1;
    await deleteLibraryDatabase();
    const old = await openAt(tooOld, (transaction) => {
      transaction.db.createObjectStore("slideshows", { keyPath: "id" }).put({ id: "show-1" });
    });
    old.close();

    const error: unknown = await openLibraryStore(indexedDB).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(UnmigratableLibraryError);
    expect(String(error)).toContain(`schema version ${tooOld}`);

    const kept = await openAt(undefined);
    try {
      expect(kept.version).toBe(tooOld);
      expect(await getAll(kept, "slideshows")).toEqual([{ id: "show-1" }]);
    } finally {
      kept.close();
      await deleteLibraryDatabase();
    }
  });
});

const V8 = OLDEST_MIGRATABLE_SCHEMA_VERSION;
const bytesOf = (text: string, type: string): StoredMedia => ({
  bytes: new TextEncoder().encode(text).slice().buffer,
  type,
});

/** Creates a v8 library: the stores a v8 `glissando` database had, holding `records`. */
async function v8Library(records: Record<string, [unknown, string?][]>): Promise<void> {
  await deleteLibraryDatabase();
  const database = await openAt(V8, (transaction) => {
    transaction.db.createObjectStore("slideshows", { keyPath: "id" });
    transaction.db.createObjectStore("imports", { keyPath: "id" });
    for (const name of ["pictures", "music", "focus", "beats", "videos", "loudness"]) {
      transaction.db.createObjectStore(name);
    }
  });
  await putAll(database, records);
  database.close();
}

describe("openLibraryStore on a v8 library", () => {
  it("opens v8 pictures, a video and a song as Blobs and leaves no bytes shape", async () => {
    const blobs = await probeBlobStorage(indexedDB);
    await v8Library({
      pictures: [
        [{ display: bytesOf("d1", "image/webp"), thumbnail: bytesOf("t1", "image/webp") }, "p1"],
        [{ display: bytesOf("d2", "image/webp"), thumbnail: bytesOf("t2", "image/webp") }, "p2"],
      ],
      videos: [[bytesOf("video", "video/mp4"), "v1"]],
      music: [[bytesOf("song", "audio/mpeg"), "m1"]],
      slideshows: [[{ id: "show-1" }]],
    });

    (await openLibraryStore(indexedDB)).close();

    const database = await openAt(undefined);
    try {
      expect(database.version).toBe(SCHEMA_VERSION);
      const pictures = (await getAll(database, "pictures")) as {
        display: StoredMedia;
        thumbnail: StoredMedia;
      }[];
      const media = [
        ...pictures.flatMap((picture) => [picture.display, picture.thumbnail]),
        ...((await getAll(database, "videos")) as StoredMedia[]),
        ...((await getAll(database, "music")) as StoredMedia[]),
      ];
      // An engine without Blob storage keeps the bytes shape, as a new library there does.
      expect(media.every((record) => "blob" in record && !("bytes" in record))).toBe(blobs);
      expect(media.every((record) => "bytes" in record && !("blob" in record))).toBe(!blobs);
      const texts = await Promise.all(media.map((record) => toBlob(record).text()));
      expect(texts).toEqual(["d1", "t1", "d2", "t2", "video", "song"]);
      expect(media.map((record) => record.type)).toEqual([
        "image/webp",
        "image/webp",
        "image/webp",
        "image/webp",
        "video/mp4",
        "audio/mpeg",
      ]);
      expect(await getAll(database, "slideshows")).toEqual([{ id: "show-1" }]);
    } finally {
      database.close();
      await deleteLibraryDatabase();
    }
  });

  it("aborts when a record cannot be rewritten and leaves v8 untouched", async ({ skip }) => {
    skip(!(await probeBlobStorage(indexedDB)), "this engine keeps the bytes shape");
    const good = { display: bytesOf("d1", "image/webp"), thumbnail: bytesOf("t1", "image/webp") };
    await v8Library({
      pictures: [
        [good, "p1"],
        [{ display: "broken" }, "p2"],
      ],
    });

    const error: unknown = await openLibraryStore(indexedDB).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);

    const kept = await openAt(undefined);
    try {
      expect(kept.version).toBe(V8);
      const pictures = await getAll(kept, "pictures");
      expect(pictures).toHaveLength(2);
      expect(pictures[1]).toEqual({ display: "broken" });
      expect(Object.keys((pictures[0] as typeof good).display)).toEqual(["bytes", "type"]);
    } finally {
      kept.close();
      await deleteLibraryDatabase();
    }
  });
});
