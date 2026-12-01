import { MILLISECONDS_PER_SECOND } from "../player/slideshow";

const MIB = 1024 * 1024;
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_LIMIT = 20;

/** The most a song may weigh: what the server accepts as an upload (MUSIC.md, "Limits"). */
export const MAX_MUSIC_BYTES = 200 * MIB;

/** Bounds the full-rate decode: about 23 MB per stereo minute at 48 kHz (MUSIC.md, "Limits"). */
export const MAX_MUSIC_DURATION_MS =
  MINUTES_PER_LIMIT * SECONDS_PER_MINUTE * MILLISECONDS_PER_SECOND;

/** The megabytes `MAX_MUSIC_BYTES` is, for the message that names the limit. */
export const MAX_MUSIC_MEGABYTES = MAX_MUSIC_BYTES / MIB;

/** The minutes `MAX_MUSIC_DURATION_MS` is, for the message that names the limit. */
export const MAX_MUSIC_MINUTES = MINUTES_PER_LIMIT;

/** Which limit a song is over. */
export type MusicLimit = "tooLarge" | "tooLong";

export class MusicOverLimitError extends Error {
  constructor(readonly limit: MusicLimit) {
    super(
      limit === "tooLarge"
        ? "the song is over the byte limit"
        : "the song is over the duration limit",
    );
    this.name = "MusicOverLimitError";
  }
}

/** Bytes are checked first, so an oversized file is never opened. */
export async function assertMusicWithinLimits(
  music: Blob,
  probeDurationMs: (music: Blob) => Promise<number>,
): Promise<void> {
  if (music.size > MAX_MUSIC_BYTES) throw new MusicOverLimitError("tooLarge");
  if ((await probeDurationMs(music)) > MAX_MUSIC_DURATION_MS)
    throw new MusicOverLimitError("tooLong");
}
