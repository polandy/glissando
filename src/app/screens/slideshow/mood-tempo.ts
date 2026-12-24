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
