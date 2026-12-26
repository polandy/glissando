import type { LibraryStore } from "../../library/library-store";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import { storedSongsAnalysis, withComposedDuration } from "./stamp-duration";

const songIds = (stored: StoredSlideshow) => stored.songs.map(({ id }) => id);

/** Stamps `durationMs` on every record written, and again when a song's beats or loudness arrive. */
export function stampingComposedDuration(store: LibraryStore): LibraryStore {
  const stamped = async (stored: StoredSlideshow) =>
    withComposedDuration(stored, await storedSongsAnalysis(store, songIds(stored)));

  const updateSlideshowWith: LibraryStore["updateSlideshowWith"] = async (id, edit) => {
    // The edit is written before any read, so a reload right after it cannot lose it.
    const edited = await store.updateSlideshowWith(id, edit);
    const analysis = await storedSongsAnalysis(store, songIds(edited));
    return store.updateSlideshowWith(id, (current) => withComposedDuration(current, analysis));
  };

  const restampUsing = async (musicId: string) => {
    const using = (await store.listSlideshows()).filter((stored) =>
      stored.songs.some(({ id }) => id === musicId),
    );
    await Promise.all(using.map(({ id }) => updateSlideshowWith(id, (current) => current)));
  };

  const overrides: Partial<LibraryStore> = {
    saveSlideshow: async (slideshow) => store.saveSlideshow(await stamped(slideshow)),
    updateSlideshow: async (slideshow) => {
      await store.updateSlideshow(slideshow);
      const analysis = await storedSongsAnalysis(store, songIds(slideshow));
      await store.updateSlideshowWith(slideshow.id, (current) =>
        withComposedDuration(current, analysis),
      );
    },
    updateSlideshowWith,
    putMusicBeats: async (musicId, beats) => {
      await store.putMusicBeats(musicId, beats);
      await restampUsing(musicId);
    },
    putMusicLoudness: async (musicId, loudness) => {
      await store.putMusicLoudness(musicId, loudness);
      await restampUsing(musicId);
    },
  };
  // The store binds its methods to itself: only these overrides stamp, so a new duration-relevant write must be listed here.
  return new Proxy(store, {
    get(target, property) {
      if (Object.hasOwn(overrides, property)) return overrides[property as keyof LibraryStore];
      const member: unknown = Reflect.get(target, property, target);
      return typeof member === "function" ? member.bind(target) : member;
    },
  });
}
