import type { MusicAnalysisPass } from "../../library/music-analysis-pass";
import type { BeatsStatus } from "./music-beats-known";
import { PlaylistFollower } from "../music-follow/playlist-follower";
import { TrackBeats, type TrackBeatsPorts } from "./track-beats";

export interface PlaylistBeatsPorts extends TrackBeatsPorts {
  readonly pass: Pick<MusicAnalysisPass, "subscribe" | "listenFor">;
}

/** Each followed song is listened for once and its `TrackBeats` kept while in the playlist. */
export class PlaylistBeats extends PlaylistFollower<BeatsStatus> {
  constructor(
    ports: PlaylistBeatsPorts,
    onChange: (status: ReadonlyMap<string, BeatsStatus>) => void,
  ) {
    super(
      {
        pass: ports.pass,
        startTrack: (songId, onTrackChange) => new TrackBeats(songId, ports, onTrackChange),
      },
      onChange,
    );
  }
}
