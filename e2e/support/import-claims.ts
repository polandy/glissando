import { expect, type Page } from "@playwright/test";
import type { ImportNote, MediaClaim } from "../../src/library/library-store";
import { LIBRARY_DATABASE_NAME } from "../../src/library/indexeddb-store";

/** The library's object store of import claims. */
const CLAIM_STORE = "imports";

function readClaims(page: Page): Promise<readonly MediaClaim[]> {
  return page.evaluate(
    ({ database, store }) =>
      new Promise<MediaClaim[]>((resolve, reject) => {
        const request = indexedDB.open(database);
        request.onerror = () => reject(request.error ?? new Error(`cannot open ${database}`));
        request.onsuccess = () => {
          const connection = request.result;
          const claims = connection.transaction(store).objectStore(store).getAll();
          claims.onsuccess = () => {
            connection.close();
            resolve(claims.result as MediaClaim[]);
          };
        };
      }),
    { database: LIBRARY_DATABASE_NAME, store: CLAIM_STORE },
  );
}

/** The running import has stored these counts in its claim: from here on a reload keeps them. */
export async function expectImportNoted(
  page: Page,
  counts: Omit<ImportNote, "slideshowId">,
): Promise<void> {
  await expect
    .poll(async () => (await readClaims(page)).filter(({ slideshowId }) => slideshowId))
    .toEqual([expect.objectContaining(counts)]);
}
