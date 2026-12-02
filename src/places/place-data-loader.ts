import { parsePlaceList, type PlaceIndex } from "./nearest-place";

export interface PlaceDataLoader {
  /** Fetches and parses once; later and concurrent calls get the same result. */
  load(): Promise<PlaceIndex>;
}

/** `fetchText` is injected; each factory call makes its own loader, never a module singleton. */
export function createPlaceDataLoader(fetchText: () => Promise<string>): PlaceDataLoader {
  // Shared by concurrent calls; cleared on rejection so a later load() retries a transient failure.
  let pendingAttempt: Promise<PlaceIndex> | null = null;

  async function load(): Promise<PlaceIndex> {
    if (pendingAttempt === null) {
      pendingAttempt = fetchText().then(parsePlaceList);
    }
    const attempt = pendingAttempt;
    try {
      return await attempt;
    } catch (error) {
      // Only clear the attempt this call awaited: a concurrent retry may have replaced it.
      if (pendingAttempt === attempt) {
        pendingAttempt = null;
      }
      throw error;
    }
  }

  return { load };
}
