import { LIBRARY_DATABASE_NAME } from "./indexeddb-schema";
import { requestResult } from "./indexeddb-records";

const PROBE_STORE = "probe";
const PROBE_KEY = "blob";
const PROBE_TYPE = "application/octet-stream";

/** True when a throwaway database stores a Blob and reads it back (WebKit private mode fails). */
export async function probeBlobStorage(indexedDB: IDBFactory): Promise<boolean> {
  const name = `${LIBRARY_DATABASE_NAME}-blob-probe-${crypto.randomUUID()}`;
  let database: IDBDatabase | undefined;
  try {
    const open = indexedDB.open(name);
    open.onupgradeneeded = () => open.result.createObjectStore(PROBE_STORE);
    database = (await requestResult(open)) as IDBDatabase;
    const stored = new Blob(["probe"], { type: PROBE_TYPE });
    const transaction = database.transaction(PROBE_STORE, "readwrite");
    const store = transaction.objectStore(PROBE_STORE);
    store.put({ blob: stored }, PROBE_KEY);
    const read = (await requestResult(store.get(PROBE_KEY))) as { blob?: unknown } | undefined;
    return read?.blob instanceof Blob && read.blob.size === stored.size;
  } catch {
    return false;
  } finally {
    database?.close();
    await requestResult(indexedDB.deleteDatabase(name)).catch(() => undefined);
  }
}
