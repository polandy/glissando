import { describe, expect, it } from "vitest";
import { NO_BEATS } from "../../../beats";
import type { MusicAnalysisPassState } from "../../../library/music-analysis-pass";
import {
  DRUMS,
  NO_CLEAR_BEAT,
  SILENT,
} from "../../../library/testing/music-analysis-pass-fixtures";
import type { SongBeats } from "../../../compose/playlist";
import type { StoredMusic } from "../../../library/stored-slideshow";
import { composedSongBeats } from "./mood-tempo";

const IDLE_PASS: MusicAnalysisPassState = {
  running: false,
  listening: new Set(),
  found: new Map(),
  undecodable: new Set(),
};

function song(id: string): StoredMusic {
  return { id, fileName: `${id}.mp3`, durationMs: 2000, mimeType: "audio/mpeg" };
}

describe("composedSongBeats", () => {
  it("takes a song's already persisted beats", () => {
    const stored: SongBeats = new Map([["a", DRUMS]]);

    const beats = composedSongBeats({ songs: [song("a")] }, stored, IDLE_PASS);

    expect(beats.get("a")).toBe(DRUMS);
  });

  it("is overtaken by the background pass once it finds a song's beats", () => {
    const stored: SongBeats = new Map([["a", NO_CLEAR_BEAT]]);
    const pass: MusicAnalysisPassState = {
      ...IDLE_PASS,
      found: new Map([["a", { beats: DRUMS, loudness: SILENT }]]),
    };

    const beats = composedSongBeats({ songs: [song("a")] }, stored, pass);

    expect(beats.get("a")).toBe(DRUMS);
  });

  it("gives a song still being listened to no beats, so it plays evenly meanwhile", () => {
    const beats = composedSongBeats({ songs: [song("a")] }, new Map(), IDLE_PASS);

    expect(beats.get("a")).toBe(NO_BEATS);
  });

  it("has an entry for every song, even ones with nothing known yet", () => {
    const beats = composedSongBeats({ songs: [song("a"), song("b")] }, new Map(), IDLE_PASS);

    expect([...beats.keys()]).toEqual(["a", "b"]);
  });
});
