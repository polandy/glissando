import type { ConvertMusic } from "../../import/music-conversion";
import { UnconvertibleMusicError } from "../../import/music-conversion";
import { MAX_MUSIC_BYTES, MAX_MUSIC_DURATION_MS } from "../../import/music-limits";
import {
  PLAIN_TEXT,
  recogniseMusicFormat,
  type ConvertibleSource,
} from "../../import/music-format";
import { UnreadableMusicError, type MusicProbe } from "../../import/music-probe";
import type { SampleOrigin } from "../sample-music/sample-song-pick";

/** What reads a picked music file: its probe, its FLAC conversion (ADR-0020) and the log. */
export interface MusicPickPorts {
  probeMusic(file: File, signal: AbortSignal): Promise<MusicProbe>;
  readonly convertMusic: ConvertMusic;
  log(error: unknown): void;
}

/** Music ready for the slideshow: the picked file, or its FLAC copy (ADR-0020). */
export interface ChosenMusic {
  readonly kind: "chosen";
  readonly file: File;
  readonly pickedName: string;
  readonly durationMs: number;
  readonly convertedFrom: ConvertibleSource | null;
  /** Set for a sample track (SAMPLE_MUSIC.md); absent for a song of the user's own. */
  readonly sample?: SampleOrigin;
}

/** A picked file that cannot be used as music. */
export interface UnusableMusic {
  readonly kind: "unusable";
  readonly pickedName: string;
  readonly reason: "unreadable" | "protected" | "tooLarge" | "tooLong";
}

const CONVERTING_SONG = "converting";
export const READING_SONG = "reading" as const;

/** Music being converted on this device. */
export interface ConvertingMusic {
  readonly kind: typeof CONVERTING_SONG;
  readonly pickedName: string;
  readonly source: ConvertibleSource;
  /** From 0 to 1. */
  readonly progress: number;
}

/** A picked file whose format is not known yet. */
export interface ReadingMusic {
  readonly kind: typeof READING_SONG;
  readonly pickedName: string;
}

/** A picked file on its way into a playlist, or found unusable; `key` names its row. */
export type PendingSong = { readonly key: number } & (
  ReadingMusic | ConvertingMusic | UnusableMusic
);

/** Converts to FLAC where a target browser cannot decode it; aborting `signal` rejects. */
export async function readPickedMusic(
  file: File,
  ports: MusicPickPorts,
  onConverting: (converting: ConvertingMusic) => void,
  signal: AbortSignal,
): Promise<ChosenMusic | UnusableMusic> {
  const unusable = (reason: UnusableMusic["reason"]): UnusableMusic => ({
    kind: "unusable",
    pickedName: file.name,
    reason,
  });
  if (file.size > MAX_MUSIC_BYTES) return unusable("tooLarge");
  try {
    const format = await recogniseMusicFormat(file);
    if (format.kind === "protected") return unusable("protected");
    // WebKit is not relied on to answer for bytes that are no audio.
    if (format.kind === PLAIN_TEXT) throw new UnreadableMusicError(file.name);
    let playable = file;
    if (format.kind === "convertible") {
      const converting = (progress: number): ConvertingMusic => ({
        kind: CONVERTING_SONG,
        pickedName: file.name,
        source: format.source,
        progress,
      });
      onConverting(converting(0));
      playable = await ports.convertMusic(
        file,
        (progress) => onConverting(converting(progress)),
        signal,
      );
    }
    if (playable.size > MAX_MUSIC_BYTES) return unusable("tooLarge");
    const { durationMs } = await ports.probeMusic(playable, signal);
    if (durationMs > MAX_MUSIC_DURATION_MS) return unusable("tooLong");
    return {
      kind: "chosen",
      file: playable,
      pickedName: file.name,
      durationMs,
      convertedFrom: format.kind === "convertible" ? format.source : null,
    };
  } catch (error) {
    if (error instanceof UnconvertibleMusicError) {
      // The decoder's reason stays in the log; the user sees the file is unusable.
      ports.log(error);
      return unusable("unreadable");
    }
    if (error instanceof UnreadableMusicError) return unusable("unreadable");
    throw error;
  }
}
