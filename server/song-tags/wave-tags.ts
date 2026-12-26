import { latin1, latin1Bytes, viewOf, type SongEdit, type SongReader } from "./song-edits";

const WAVE_SIGNATURE = /^RIFF.{4}WAVE$/s;
const FIRST_CHUNK_AT = 12;
const CHUNK_HEADER_BYTES = 8;
const DATA_CHUNK = "data";
/** What a WAV plays by; `LIST`, `id3 `, `bext`, `iXML` and any other chunk may name someone. */
const KEPT_CHUNKS: ReadonlySet<string> = new Set(["fmt ", "fact", DATA_CHUNK]);
/** The chunk every reader skips. */
const EMPTY_CHUNK = latin1Bytes("JUNK");

export const isWave = (signature: Uint8Array): boolean => WAVE_SIGNATURE.test(latin1(signature));

export async function waveTagEdits(song: SongReader, start: number): Promise<SongEdit[]> {
  const edits: SongEdit[] = [];
  let at = start + FIRST_CHUNK_AT;
  for (;;) {
    const header = await song.read(at, CHUNK_HEADER_BYTES);
    if (header.length < CHUNK_HEADER_BYTES) return edits;
    const id = latin1(header.subarray(0, 4));
    const size = viewOf(header).getUint32(4, true);
    // A recorder that never learnt the length leaves it 0: the sound then runs to the end.
    if (id === DATA_CHUNK && size === 0) return edits;
    const end = at + CHUNK_HEADER_BYTES + size;
    if (!KEPT_CHUNKS.has(id)) {
      edits.push({ start: at, bytes: EMPTY_CHUNK }, { start: at + CHUNK_HEADER_BYTES, end });
    }
    at = end + (await padding(song, end, size));
  }
}

/** A chunk of odd size is followed by a zero, though some writers leave it out. */
async function padding(song: SongReader, end: number, size: number): Promise<number> {
  if (size % 2 === 0) return 0;
  const [next] = await song.read(end, 1);
  return next === 0 ? 1 : 0;
}
