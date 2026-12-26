import type { StoredSlideshow } from "../../library/stored-slideshow";

/** Which slideshows still hold the song Glissando chose, on this device (ADR-0067). */
export interface ChosenSongMarks {
  has(slideshowId: string): boolean;
  add(slideshowId: string): void;
  remove(slideshowId: string): void;
  /** Told of every removal, with or without a mark; returns the unsubscribe function. */
  onRemove(listener: (slideshowId: string) => void): () => void;
}

const MARKS_KEY = "glissando.songChosenForYou";

/** The slice of Web Storage the marks need. */
type MarkStorage = Pick<Storage, "getItem" | "setItem">;

/** Fail-soft: a broken or refused storage holds no marks. */
export function createStorageChosenSongMarks(
  storage: MarkStorage,
  log: (error: unknown) => void,
): ChosenSongMarks {
  const read = (): readonly string[] => {
    try {
      const value: unknown = JSON.parse(storage.getItem(MARKS_KEY) ?? "[]");
      if (Array.isArray(value) && value.every((id) => typeof id === "string")) return value;
      throw new Error(`${MARKS_KEY} does not hold a list of slideshow ids`);
    } catch (error) {
      log(error);
      return [];
    }
  };
  const write = (ids: readonly string[]): void => {
    try {
      storage.setItem(MARKS_KEY, JSON.stringify(ids));
    } catch (error) {
      log(error);
    }
  };
  const removalListeners = new Set<(slideshowId: string) => void>();
  return {
    onRemove: (listener) => {
      removalListeners.add(listener);
      return () => removalListeners.delete(listener);
    },
    has: (slideshowId) => read().includes(slideshowId),
    add: (slideshowId) => write([...new Set([...read(), slideshowId])]),
    remove: (slideshowId) => {
      for (const listener of removalListeners) listener(slideshowId);
      const ids = read();
      // Every music edit ends here: nothing is written for a slideshow without a mark.
      if (ids.includes(slideshowId)) write(ids.filter((id) => id !== slideshowId));
    },
  };
}

/** A mark counts only while this holds: another device may have changed the music. */
export function isSampleSongAlone(slideshow: Pick<StoredSlideshow, "songs">): boolean {
  return slideshow.songs.length === 1 && slideshow.songs[0]?.sampleTrack !== undefined;
}
