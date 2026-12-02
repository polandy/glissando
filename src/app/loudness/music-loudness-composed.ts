import type { SongLoudness } from "../../compose";
import type { LibraryStore } from "../../library/library-store";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import type { MusicLoudness } from "../../loudness";

/** A song not measured yet is absent; unreadable loudness is logged and it plays unlevelled. */
export async function storedSongLoudness(
  store: Pick<LibraryStore, "musicLoudness">,
  stored: StoredSlideshow,
  log: (error: unknown) => void,
): Promise<SongLoudness> {
  const found = await Promise.all(
    stored.songs.map(async ({ id }): Promise<[string, MusicLoudness] | undefined> => {
      try {
        const loudness = await store.musicLoudness(id);
        return loudness === undefined ? undefined : [id, loudness];
      } catch (error) {
        log(error);
        return undefined;
      }
    }),
  );
  return new Map(found.filter((entry) => entry !== undefined));
}
