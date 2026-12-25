import type { Page } from "@playwright/test";
import { LIBRARY_DATABASE_NAME } from "../../src/library/indexeddb-store";

/** The library's object store of picture files. */
const PICTURE_STORE = "pictures";
/** The library's object store of claims; an import claims each picture before storing it. */
const CLAIM_STORE = "imports";

/** Where the page keeps the release of the held store. */
interface HoldingWindow {
  releaseHeldStore?: () => void;
}

/** Holds whatever reads or writes a picture file. Returns the release. */
export function holdPictureStore(page: Page): Promise<() => Promise<void>> {
  return holdStore(page, PICTURE_STORE);
}

/** Holds an import at its next picture, while stored pictures can be read. Returns the release. */
export function holdImport(page: Page): Promise<() => Promise<void>> {
  return holdStore(page, CLAIM_STORE);
}

/** An open read-write transaction on the store: later ones queue. */
async function holdStore(page: Page, name: string): Promise<() => Promise<void>> {
  await page.evaluate(
    ({ database, store }) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open(database);
        request.onerror = () => reject(request.error ?? new Error(`cannot open ${database}`));
        request.onsuccess = () => {
          const connection = request.result;
          const transaction = connection.transaction(store, "readwrite");
          const records = transaction.objectStore(store);
          let held = true;
          // A transaction ends once no request is pending, so one request follows the next.
          const keepAlive = (): void => {
            if (held) {
              records.count().onsuccess = keepAlive;
            }
          };
          keepAlive();
          transaction.oncomplete = () => connection.close();
          (globalThis as HoldingWindow).releaseHeldStore = () => {
            held = false;
          };
          resolve();
        };
      }),
    { database: LIBRARY_DATABASE_NAME, store: name },
  );
  return () => page.evaluate(() => (globalThis as HoldingWindow).releaseHeldStore?.());
}
