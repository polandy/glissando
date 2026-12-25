import { untrack } from "svelte";
import type { SongBeats } from "../../compose/playlist";
import { NO_SONG_BEATS } from "../../compose/playlist";
import type { MusicAnalysisPass, MusicAnalysisPassState } from "../../library/music-analysis-pass";
import type { LibraryStore } from "../../library/library-store";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import { storedSongBeats } from "../beats/music-beats-known";
import { composedSongBeats } from "../screens/slideshow/mood-tempo";

/** The beats the mood paces to (ADR-0045), overtaken by what the pass finds. */
export class ScreenMoodBeats {
  #storedBeats = $state.raw<SongBeats>(NO_SONG_BEATS);
  #passState: MusicAnalysisPassState;
  readonly #pass: Pick<MusicAnalysisPass, "state" | "subscribe">;
  readonly #store: Pick<LibraryStore, "musicBeats">;
  readonly #log: (error: unknown) => void;

  #beatsCache: {
    songs: StoredSlideshow["songs"];
    storedBeats: SongBeats;
    pass: MusicAnalysisPassState;
    beats: SongBeats;
  } | null = null;

  constructor(
    pass: Pick<MusicAnalysisPass, "state" | "subscribe">,
    store: Pick<LibraryStore, "musicBeats">,
    log: (error: unknown) => void,
  ) {
    this.#pass = pass;
    this.#passState = $state.raw(pass.state);
    this.#store = store;
    this.#log = log;
  }

  /** Reuses the last map while nothing changed, so an unrelated render keeps the preview going. */
  beatsOf(stored: StoredSlideshow): SongBeats {
    const cache = this.#beatsCache;
    if (
      cache !== null &&
      cache.songs === stored.songs &&
      cache.storedBeats === this.#storedBeats &&
      cache.pass === this.#passState
    ) {
      return cache.beats;
    }
    const composed = composedSongBeats(stored, this.#storedBeats, this.#passState);
    // The pass publishes on every step of its progress; a new map would restart the preview.
    const beats = cache !== null && sameSongBeats(cache.beats, composed) ? cache.beats : composed;
    this.#beatsCache = {
      songs: stored.songs,
      storedBeats: this.#storedBeats,
      pass: this.#passState,
      beats,
    };
    return beats;
  }

  /** Rereads the beats whenever the songs change; call during component initialisation. */
  loadWithSongs(shown: () => StoredSlideshow | null): void {
    const songIds = $derived((shown()?.songs ?? []).map(({ id }) => id).join(","));
    $effect(() => {
      void songIds;
      const stored = untrack(shown);
      if (stored !== null) this.#load(stored);
    });
  }

  #load(stored: StoredSlideshow): void {
    storedSongBeats(this.#store, stored, this.#log).then(
      (beats) => (this.#storedBeats = beats),
      this.#log,
    );
  }

  /** Follows the pass; returns the unsubscribe. */
  follow(): () => void {
    return this.#pass.subscribe((next) => (this.#passState = next));
  }
}

function sameSongBeats(known: SongBeats, next: SongBeats): boolean {
  return (
    known.size === next.size &&
    [...next].every(([songId, beats]) => known.has(songId) && known.get(songId) === beats)
  );
}
