import { before, latin1, type SongReader, type TrailingTag } from "./song-edits";

/** Lyrics3 behind an MP3, in front of its ID3v1 tag: words, and in version 2 names as well. */

const BEGIN = "LYRICSBEGIN";
const V1_END = "LYRICSEND";
const V2_END = "LYRICS200";
const END_BYTES = 9;
/** The longest text version 1 allows, which gives no size. */
const V1_MAX_TEXT_BYTES = 5100;
/** Version 2's size, from `BEGIN` up to the size itself, in digits. */
const V2_SIZE_BYTES = 6;
const V2_SIZE = /^\d{6}$/;

export async function lyrics3EndingAt(
  song: SongReader,
  end: number,
): Promise<TrailingTag | undefined> {
  const marker = latin1(await before(song, end, END_BYTES));
  const start =
    marker === V2_END
      ? await v2Start(song, end - END_BYTES)
      : marker === V1_END
        ? await v1Start(song, end - END_BYTES)
        : undefined;
  return start === undefined ? undefined : { start, edits: [{ start, end }] };
}

async function v2Start(song: SongReader, sizeEnd: number): Promise<number | undefined> {
  const size = latin1(await before(song, sizeEnd, V2_SIZE_BYTES));
  if (!V2_SIZE.test(size)) return undefined;
  const start = sizeEnd - V2_SIZE_BYTES - Number(size);
  if (start < 0) return undefined;
  return latin1(await song.read(start, BEGIN.length)) === BEGIN ? start : undefined;
}

async function v1Start(song: SongReader, textEnd: number): Promise<number | undefined> {
  const searched = Math.min(textEnd, BEGIN.length + V1_MAX_TEXT_BYTES);
  const at = latin1(await before(song, textEnd, searched)).lastIndexOf(BEGIN);
  return at < 0 ? undefined : textEnd - searched + at;
}
