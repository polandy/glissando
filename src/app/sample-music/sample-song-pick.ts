import {
  downloadSampleTrack,
  type SampleDownloadPorts,
  type SampleDownloadResult,
} from "../../sample-music/sample-download";
import {
  sampleFileName,
  sampleMediaId,
  type SampleTrack,
  type SampleTrackId,
} from "../../sample-music/sample-tracks";

/** What picking a sample track needs: a download and the on-device check (SAMPLE_MUSIC.md). */
export interface SampleSongPickPorts extends SampleDownloadPorts {
  readonly baseUrl: string;
  hasMusic(id: string): Promise<boolean>;
  musicBlob(id: string): Promise<Blob>;
}

export type SampleSongPickResult =
  | { readonly kind: "onDevice"; readonly file: File }
  | { readonly kind: "downloaded"; readonly file: File }
  | { readonly kind: typeof PICK_ABORTED }
  | { readonly kind: typeof PICK_FAILED; readonly cause: SampleDownloadResult };

export const DOWNLOADING_SAMPLE = "downloadingSample";
export const PICK_ABORTED = "aborted";
export const PICK_FAILED = "failed";

/** A sample track's row while it downloads, keyed and titled for the song list (SAMPLE_MUSIC.md). */
export interface DownloadingSampleSong {
  readonly kind: typeof DOWNLOADING_SAMPLE;
  readonly trackId: SampleTrackId;
  readonly title: string;
  /** From 0 to 1. */
  readonly progress: number;
}

/** A sample track whose download failed; offered again until its row is taken away. */
export interface FailedSampleDownload {
  readonly kind: "failedSampleDownload";
  readonly trackId: SampleTrackId;
  readonly title: string;
}

export type SampleSongRow = DownloadingSampleSong | FailedSampleDownload;

/** Where a chosen sample track's bytes came from, carried to where it is stored. */
export interface SampleOrigin {
  readonly trackId: SampleTrackId;
  /** The device already held the track: storing it writes no new bytes. */
  readonly alreadyStored: boolean;
}

/** A row that may be a sample track: a chosen song carries `sample`, or a `SampleSongRow` itself. */
type SampleRowLike =
  | SampleSongRow
  | { readonly kind: string; readonly trackId?: undefined; readonly sample?: SampleOrigin };

/** Whether `trackId` already has a row among `songs`: downloading, or chosen (SAMPLE_MUSIC.md). */
export function sampleTrackIsAdded<Song extends SampleRowLike>(
  songs: readonly Song[],
  trackId: SampleTrackId,
): boolean {
  return songs.some(
    (song) =>
      (song.kind === "downloadingSample" && song.trackId === trackId) ||
      (song.kind === "chosen" && song.sample?.trackId === trackId),
  );
}

/** The row (chosen, downloading or failed) holding `trackId` among `songs`, if any. */
export function sampleTrackRow<Song extends SampleRowLike>(
  songs: readonly Song[],
  trackId: SampleTrackId,
): Song | undefined {
  return songs.find(
    (song) =>
      ((song.kind === "downloadingSample" || song.kind === "failedSampleDownload") &&
        song.trackId === trackId) ||
      (song.kind === "chosen" && song.sample?.trackId === trackId),
  );
}

/** A `File` like a picked MP3, taking the same path (ADR-0042); on-device skips `onProgress`. */
export async function pickSampleTrack(
  track: SampleTrack,
  ports: SampleSongPickPorts,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<SampleSongPickResult> {
  const mediaId = sampleMediaId(track.id);
  if (await ports.hasMusic(mediaId)) {
    const blob = await ports.musicBlob(mediaId);
    return { kind: "onDevice", file: toSampleFile(track, blob) };
  }
  const result = await downloadSampleTrack(
    track,
    ports.baseUrl,
    ports,
    (receivedBytes, totalBytes) => onProgress(totalBytes === 0 ? 1 : receivedBytes / totalBytes),
    signal,
  );
  if (result.kind === PICK_ABORTED) return { kind: PICK_ABORTED };
  if (result.kind !== "success") return { kind: PICK_FAILED, cause: result };
  return { kind: "downloaded", file: toSampleFile(track, new Blob([result.bytes])) };
}

function toSampleFile(track: SampleTrack, blob: Blob): File {
  return new File([blob], sampleFileName(track), { type: "audio/mpeg" });
}
