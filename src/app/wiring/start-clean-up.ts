import type { LibraryStore } from "../../library/library-store";
import type { ClaimLocks } from "../import/claim-locks";
import type { CutOffImports } from "../import/cut-off-imports";

export interface StartCleanUpPorts {
  readonly store: Pick<LibraryStore, "deleteUnreferencedMedia" | "listClaims" | "releaseClaim">;
  /** Null where the browser has no Web Locks. */
  readonly claimLocks: ClaimLocks | null;
  readonly cutOffImports: Pick<CutOffImports, "remember">;
  now(): Date;
  reportError(error: unknown): void;
}

/**
 * Remembers the imports cut off, then deletes the media nothing uses; returns that clean-up. In
 * this order, because the clean-up drops old claims and with them the word of a cut-off import.
 */
export function startCleanUp(ports: StartCleanUpPorts): () => void {
  const { store, now, reportError } = ports;
  const deleteAbandonedMedia = (): void => {
    store.deleteUnreferencedMedia(now()).catch(reportError);
  };
  rememberCutOffImports(ports).catch(reportError).finally(deleteAbandonedMedia);
  return deleteAbandonedMedia;
}

/** A claim that names a slideshow was locked first, so one whose lock is free lost its tab. */
async function rememberCutOffImports(ports: StartCleanUpPorts): Promise<void> {
  const { store, claimLocks } = ports;
  if (claimLocks === null) return;
  for (const { id, slideshowId } of await store.listClaims()) {
    if (slideshowId !== undefined) await claimLocks.ifFree(id, () => settle(id, ports));
  }
}

/** Reads the claim again under its lock: an import that ended meanwhile has released it. */
async function settle(claimId: string, ports: StartCleanUpPorts): Promise<void> {
  const { store, cutOffImports } = ports;
  const claim = (await store.listClaims()).find(({ id }) => id === claimId);
  if (claim?.slideshowId === undefined) return;
  const { slideshowId, expectedCount = 0, arrivedCount = 0, startedAt } = claim;
  cutOffImports.remember(slideshowId, {
    expected: expectedCount,
    arrived: arrivedCount,
    startedAt,
  });
  await store.releaseClaim(claimId);
}
