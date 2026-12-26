import type { SongEdit, SongReader } from "./song-edits";

export const FLAC_MARKER = "fLaC";
export const FLAC_BLOCK_HEADER_BYTES = 4;
const STREAMINFO_BLOCK = 0;
const PADDING_BLOCK = 1;
const SEEKTABLE_BLOCK = 3;
/** Set on the last metadata block; the audio follows it. */
const LAST_BLOCK = 0x80;

/** The type byte of an empty block in place of the one that starts with `first`. */
export const paddingBlock = (first: number): number => (first & LAST_BLOCK) | PADDING_BLOCK;

/** Every metadata block but the stream's description and seek table becomes padding. */
export async function flacTagEdits(song: SongReader, start: number): Promise<SongEdit[]> {
  const edits: SongEdit[] = [];
  let at = start + FLAC_MARKER.length;
  for (;;) {
    const [first, high, middle, low] = await song.read(at, FLAC_BLOCK_HEADER_BYTES);
    if (first === undefined || high === undefined || middle === undefined || low === undefined) {
      return edits;
    }
    const end = at + FLAC_BLOCK_HEADER_BYTES + high * 0x10000 + middle * 0x100 + low;
    const type = first & ~LAST_BLOCK;
    if (type !== STREAMINFO_BLOCK && type !== SEEKTABLE_BLOCK) {
      edits.push(
        { start: at, bytes: Uint8Array.of(paddingBlock(first)) },
        { start: at + FLAC_BLOCK_HEADER_BYTES, end },
      );
    }
    if ((first & LAST_BLOCK) !== 0) return edits;
    at = end;
  }
}
