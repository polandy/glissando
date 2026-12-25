import type { Page } from "@playwright/test";
import { LIBRARY_DATABASE_NAME } from "../../src/library/indexeddb-store";
import { silentTrack } from "./media";

const MUSIC_STORE = "music";

const CLAIM_STORE = "imports";

/**
 * Puts a small track under a sample's media id, as a finished download would leave it. With
 * `claimed`, no clean-up deletes it while no slideshow plays it yet.
 */
export async function storeSampleTrackOnDevice(
  page: Page,
  mediaId: string,
  { claimed = false }: { readonly claimed?: boolean } = {},
): Promise<void> {
  const bytes = Array.from(silentTrack("stored.wav", 2).buffer);
  await page.evaluate(
    ({ database, store, claims, id, content, claim }) =>
      new Promise<void>((resolve, reject) => {
        const opening = indexedDB.open(database);
        opening.onerror = () => reject(opening.error ?? new Error(`cannot open ${database}`));
        opening.onsuccess = () => {
          const transaction = opening.result.transaction([store, claims], "readwrite");
          if (claim) {
            const startedAt = new Date().toISOString();
            transaction.objectStore(claims).put({ id: "e2e-claim", startedAt, mediaIds: [id] });
          }
          const record = { bytes: new Uint8Array(content).buffer, type: "audio/wav" };
          transaction.objectStore(store).put(record, id);
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error ?? new Error("put failed"));
        };
      }),
    {
      database: LIBRARY_DATABASE_NAME,
      store: MUSIC_STORE,
      claims: CLAIM_STORE,
      id: mediaId,
      content: bytes,
      claim: claimed,
    },
  );
}
