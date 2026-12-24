import type { StoredMusic } from "../../library/stored-slideshow";
import {
  sampleMediaId,
  type SampleTrack,
  type SampleTrackId,
} from "../../sample-music/sample-tracks";
import {
  pickSampleTrack,
  sampleTrackIsAdded,
  sampleTrackRow,
  type SampleSongPickPorts,
  type SampleSongRow,
} from "../sample-music/sample-song-pick";
import type { ChosenSong } from "./import-session-types";
import { replaceRow, type SongRowHost } from "./song-row-host";

/** Whether `trackId` already has a row: downloading or chosen (SAMPLE_MUSIC.md). */
export function isSampleTrackAdded(host: SongRowHost, trackId: SampleTrackId): boolean {
  return sampleTrackIsAdded(host.songs(), trackId);
}

/** A listed track is left alone. With `dropFailed`, a failed download leaves no row behind. */
export async function addSampleTrack(
  host: SongRowHost,
  track: SampleTrack,
  sampleMusic: SampleSongPickPorts | undefined,
  dropFailed = false,
): Promise<void> {
  if (isSampleTrackAdded(host, track.id)) return;
  if (sampleMusic === undefined) {
    throw new Error("cannot add a sample track: sample music is disabled for this build");
  }
  // Replaces a failed row, so Add never leaves two rows for one track.
  const withoutFailed = host
    .songs()
    .filter((song) => song !== sampleTrackRow(host.songs(), track.id));
  const key = host.nextKey();
  host.setSongs([
    ...withoutFailed,
    { key, kind: "downloadingSample", trackId: track.id, title: track.title, progress: 0 },
  ]);
  const signal = host.beginRead(key);
  await takeSampleTrack(host, track, sampleMusic, key, signal, dropFailed);
}

/** Takes the row holding `trackId` out of the list, cancelling its download. */
export function removeSampleTrack(host: SongRowHost, trackId: SampleTrackId): void {
  const row = sampleTrackRow(host.songs(), trackId);
  if (row !== undefined) host.removeSong(row.key);
}

async function takeSampleTrack(
  host: SongRowHost,
  track: SampleTrack,
  sampleMusic: SampleSongPickPorts,
  key: number,
  signal: AbortSignal,
  dropFailed: boolean,
): Promise<void> {
  const row = (progress: number): SampleSongRow => ({
    kind: "downloadingSample",
    trackId: track.id,
    title: track.title,
    progress,
  });
  try {
    const result = await pickSampleTrack(
      track,
      sampleMusic,
      (progress) => replaceRow(host, key, { key, ...row(progress) }),
      signal,
    );
    if (signal.aborted) return;
    if (result.kind === "aborted") {
      if (dropFailed) host.removeSong(key);
      return;
    }
    if (result.kind === "failed") {
      if (dropFailed) {
        host.removeSong(key);
        return;
      }
      replaceRow(host, key, {
        key,
        kind: "failedSampleDownload",
        trackId: track.id,
        title: track.title,
      });
      return;
    }
    replaceRow(host, key, {
      key,
      kind: "chosen",
      file: result.file,
      pickedName: result.file.name,
      durationMs: track.durationMs,
      convertedFrom: null,
      sample: { trackId: track.id, alreadyStored: result.kind === "onDevice" },
    });
  } catch (error) {
    if (signal.aborted) return;
    host.removeSong(key);
    throw error;
  } finally {
    host.endRead(key);
  }
}

/** What storing the chosen songs' audio needs from the device: a claim, a write, a fresh id. */
export interface ChosenSongStorage {
  putMusic(id: string, audio: File): Promise<void>;
  claim(id: string): Promise<void>;
  newId(): string;
}

/** Claimed before written; a sample track already on the device writes no new bytes. */
export async function storeChosenSongs(
  songs: readonly ChosenSong[],
  storage: ChosenSongStorage,
): Promise<StoredMusic[]> {
  const stored: StoredMusic[] = [];
  for (const song of songs) {
    const id = song.sample === undefined ? storage.newId() : sampleMediaId(song.sample.trackId);
    await storage.claim(id);
    if (song.sample === undefined || !song.sample.alreadyStored) {
      await storage.putMusic(id, song.file);
    }
    stored.push(songRecord(id, song));
  }
  return stored;
}

export function songRecord(id: string, song: ChosenSong): StoredMusic {
  return {
    id,
    fileName: song.file.name,
    durationMs: song.durationMs,
    mimeType: song.file.type,
    ...(song.sample === undefined ? {} : { sampleTrack: song.sample.trackId }),
  };
}
