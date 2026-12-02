import { moodTempo } from "../../../compose/mood-settings";
import type { SongBeats } from "../../../compose/playlist";
import type { MusicAnalysisPassState } from "../../../library/music-analysis-pass";
import type { StoredMusic, StoredSlideshow } from "../../../library/stored-slideshow";
import { beatsStatus, composedBeats } from "../../beats/music-beats-known";

/** Stored beats overtaken by the pass's, so the preview re-paces once a song gets a result. */
export function composedSongBeats(
  stored: Pick<StoredSlideshow, "songs">,
  storedBeats: SongBeats,
  pass: MusicAnalysisPassState,
): SongBeats {
  return new Map(
    stored.songs.map((song: StoredMusic) => [
      song.id,
      composedBeats(beatsStatus(song.id, storedBeats.get(song.id), pass)),
    ]),
  );
}

/** `undefined` without a clear beat; under Custom too, so every tile paces the same. */
export function slideshowMoodBpm(
  stored: Pick<StoredSlideshow, "songs">,
  storedBeats: SongBeats,
  pass: MusicAnalysisPassState,
): number | undefined {
  return moodTempo(stored, composedSongBeats(stored, storedBeats, pass));
}
