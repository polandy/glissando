import type { MusicFileStore } from "../music-files";

/** Bytes of a song file to send in place of the stored ones: `bytes`, or zeros up to `end`. */
export type SongEdit =
  | { readonly start: number; readonly bytes: Uint8Array }
  | { readonly start: number; readonly end: number; readonly bytes?: undefined };

/** Random access to a stored song. */
export interface SongReader {
  readonly size: number;
  /** The bytes from `start` on, fewer than `length` only at the end of the file. */
  read(start: number, length: number): Promise<Uint8Array>;
}

/** A tag behind a song, the last thing before the position it was looked for at. */
export interface TrailingTag {
  readonly start: number;
  readonly edits: readonly SongEdit[];
}

/** The `length` bytes before `end`, or none when the file holds fewer. */
export const before = (song: SongReader, end: number, length: number): Promise<Uint8Array> =>
  end < length ? Promise.resolve(new Uint8Array(0)) : song.read(end - length, length);

/** The song as if its file ended at `size`. */
export const upTo = (song: SongReader, size: number): SongReader => ({
  size,
  read: (start, length) => song.read(start, Math.max(0, Math.min(length, size - start))),
});

/** Formats are walked in small steps forward, so one read of the file serves many of them. */
const READ_AHEAD_BYTES = 256 * 1024;

export function songReader(store: MusicFileStore, hash: string, size: number): SongReader {
  let windowStart = 0;
  let window = new Uint8Array(0);
  return {
    size,
    async read(start, length) {
      const end = Math.min(start + length, size);
      if (start >= end) return new Uint8Array(0);
      if (start < windowStart || end > windowStart + window.length) {
        const last = Math.min(Math.max(end, start + READ_AHEAD_BYTES), size) - 1;
        const chunks = await store.read(hash, { start, end: last });
        if (chunks === undefined) throw new Error(`music file ${hash} is gone`);
        window = await joined(chunks, last - start + 1);
        windowStart = start;
      }
      return window.subarray(start - windowStart, end - windowStart);
    },
  };
}

async function joined(chunks: AsyncIterable<Uint8Array>, length: number) {
  const bytes = new Uint8Array(length);
  let offset = 0;
  for await (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
}

/** The chunks, read from the file's byte `position` on, with the edits made. */
export async function* edited(
  chunks: AsyncIterable<Uint8Array>,
  position: number,
  edits: readonly SongEdit[],
): AsyncGenerator<Uint8Array> {
  let chunkStart = position;
  for await (const chunk of chunks) {
    // A copy: an in-memory store hands out its own bytes.
    const bytes = chunk.slice();
    for (const edit of edits) apply(edit, bytes, chunkStart);
    yield bytes;
    chunkStart += bytes.length;
  }
}

function apply(edit: SongEdit, chunk: Uint8Array, chunkStart: number): void {
  const editEnd = edit.bytes !== undefined ? edit.start + edit.bytes.length : edit.end;
  const from = Math.max(edit.start, chunkStart);
  const to = Math.min(editEnd, chunkStart + chunk.length);
  if (from >= to) return;
  if (edit.bytes !== undefined) {
    chunk.set(edit.bytes.subarray(from - edit.start, to - edit.start), from - chunkStart);
  } else {
    chunk.fill(0, from - chunkStart, to - chunkStart);
  }
}

/** The bytes as text, one character a byte, as the formats spell their names. */
export const latin1 = (bytes: Uint8Array): string => String.fromCharCode(...bytes);

export const latin1Bytes = (text: string): Uint8Array =>
  Uint8Array.from(text, (character) => character.charCodeAt(0));

export const viewOf = (bytes: Uint8Array): DataView =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
