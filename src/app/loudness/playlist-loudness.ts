import type { MusicAnalysisPass } from "../../library/music-analysis-pass";
import type { LoudnessStatus } from "./music-loudness-known";
import { PlaylistFollower } from "../music-follow/playlist-follower";
import { TrackLoudness, type TrackLoudnessPorts } from "./track-loudness";

export interface PlaylistLoudnessPorts extends TrackLoudnessPorts {
  readonly pass: Pick<MusicAnalysisPass, "subscribe" | "listenFor">;
}

/** Each followed song is measured once and its `TrackLoudness` kept while in the playlist. */
export class PlaylistLoudness extends PlaylistFollower<LoudnessStatus> {
  constructor(
    ports: PlaylistLoudnessPorts,
    onChange: (status: ReadonlyMap<string, LoudnessStatus>) => void,
  ) {
    super(
      {
        pass: ports.pass,
        startTrack: (songId, onTrackChange) => new TrackLoudness(songId, ports, onTrackChange),
      },
      onChange,
    );
  }
}
