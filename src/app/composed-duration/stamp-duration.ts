import type { LibraryStore } from "../../library/library-store";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import type { BeatsStatus } from "../beats/music-beats-known";
import type { LoudnessStatus } from "../loudness/music-loudness-known";
import { slideshowTimes } from "../music-editor/slideshow-times";

/** What the store knows of the songs' beats and loudness, a song not analysed yet being absent. */
export interface SongsAnalysis {
  readonly beats: ReadonlyMap<string, BeatsStatus>;
  readonly loudness: ReadonlyMap<string, LoudnessStatus>;
}

export async function storedSongsAnalysis(
  store: Pick<LibraryStore, "musicBeats" | "musicLoudness">,
  songIds: readonly string[],
): Promise<SongsAnalysis> {
  const beats = new Map<string, BeatsStatus>();
  const loudness = new Map<string, LoudnessStatus>();
  await Promise.all(
    songIds.map(async (id) => {
      const [foundBeats, foundLoudness] = await Promise.all([
        store.musicBeats(id),
        store.musicLoudness(id),
      ]);
      if (foundBeats !== undefined) beats.set(id, { kind: "known", beats: foundBeats });
      if (foundLoudness !== undefined) loudness.set(id, { kind: "known", loudness: foundLoudness });
    }),
  );
  return { beats, loudness };
}

/** The record with its composed length, as the player will play it with what is known now. */
export function withComposedDuration(
  stored: StoredSlideshow,
  { beats, loudness }: SongsAnalysis,
): StoredSlideshow {
  const durationMs = slideshowTimes(stored, beats, loudness).slideshowMs;
  const next: { -readonly [K in keyof StoredSlideshow]: StoredSlideshow[K] } = {
    ...stored,
    durationMs,
  };
  if (stored.songs.some(({ id }) => !beats.has(id))) {
    next.durationApproximate = true;
  } else {
    delete next.durationApproximate;
  }
  return next;
}

/** `stored` showing the length `stamped` carries. */
export function withDurationOf(stored: StoredSlideshow, stamped: StoredSlideshow): StoredSlideshow {
  const next: { -readonly [K in keyof StoredSlideshow]: StoredSlideshow[K] } = { ...stored };
  if (stamped.durationMs === undefined) delete next.durationMs;
  else next.durationMs = stamped.durationMs;
  if (stamped.durationApproximate === undefined) delete next.durationApproximate;
  else next.durationApproximate = stamped.durationApproximate;
  return next;
}
