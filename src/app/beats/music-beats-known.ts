import { NO_BEATS, type MusicBeats } from "../../beats";
import type { SongBeats } from "../../compose";
import type { MusicAnalysisPassState } from "../../library/music-analysis-pass";
import { READING_STORED } from "../music-follow/track-follower";
import type { LibraryStore } from "../../library/library-store";
import type { StoredSlideshow } from "../../library/stored-slideshow";

/** A song not yet listened to is absent; unreadable beats are logged; plays evenly (ADR-0021). */
export async function storedSongBeats(
  store: Pick<LibraryStore, "musicBeats">,
  stored: StoredSlideshow,
  log: (error: unknown) => void,
): Promise<SongBeats> {
  const found = await Promise.all(
    stored.songs.map(async ({ id }): Promise<[string, MusicBeats] | undefined> => {
      try {
        const beats = await store.musicBeats(id);
        return beats === undefined ? undefined : [id, beats];
      } catch (error) {
        log(error);
        return undefined;
      }
    }),
  );
  return new Map(found.filter((entry) => entry !== undefined));
}

/** Found, undecodable here, or still listened for, also after a failure: the next pass retries. */
export type BeatsStatus =
  | { readonly kind: "known"; readonly beats: MusicBeats }
  | { readonly kind: "listening" }
  | { readonly kind: "undecodable" };

/** The pass stores before it publishes, so what it found is never older than `stored`. */
export function beatsStatus(
  musicId: string,
  stored: MusicBeats | undefined | typeof READING_STORED,
  pass: MusicAnalysisPassState,
): BeatsStatus {
  const beats = pass.found.get(musicId)?.beats ?? (stored === READING_STORED ? undefined : stored);
  if (beats !== undefined) {
    return { kind: "known", beats };
  }
  return pass.undecodable.has(musicId) ? { kind: "undecodable" } : { kind: "listening" };
}

/** The beats an editor composes with: until a result is known, the pictures share the music evenly. */
export function composedBeats(status: BeatsStatus): MusicBeats {
  return status.kind === "known" ? status.beats : NO_BEATS;
}
