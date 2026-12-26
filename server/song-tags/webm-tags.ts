import { viewOf, type SongEdit, type SongReader } from "./song-edits";

/** Element ids of WebM (Matroska), with their length marker. */
const EBML_HEADER = 0x1a45dfa3;
const CLUSTER = 0x1f43b675;
const VOID = 0xec;

/** Elements whose content is walked: the tags sit in them or beside them. */
const WALKED: ReadonlySet<number> = new Set([
  0x18538067, // Segment
  0x1549a966, // Info
  0x1654ae6b, // Tracks
  0xae, // TrackEntry
]);

/** Elements that may name someone, and `Void`, which may hold what an editor deleted. */
const BLANKED: ReadonlySet<number> = new Set([
  0x1254c367, // Tags
  0x1941a469, // Attachments
  0x1043a770, // Chapters
  0x7ba9, // Title
  0x7384, // SegmentFilename
  0x3c83ab, // PrevFilename
  0x3e83bb, // NextFilename
  0x4461, // DateUTC
  0x536e, // a track's Name
  0xbf, // CRC-32, which fits only the original
  VOID,
]);

const MAX_ID_BYTES = 4;
const MAX_SIZE_BYTES = 8;

export const isWebm = (signature: Uint8Array): boolean =>
  signature.length >= MAX_ID_BYTES && viewOf(signature).getUint32(0) === EBML_HEADER;

interface Element {
  readonly id: number;
  readonly contentStart: number;
  /** Undefined while unknown, as in a browser's own recording: up to the next of its kind. */
  readonly end: number | undefined;
}

/** Walks the elements in file order; ids are unique across levels, so the level never matters. */
export async function webmTagEdits(song: SongReader, start: number): Promise<SongEdit[]> {
  const edits: SongEdit[] = [];
  let at = start;
  for (;;) {
    const element = await elementAt(song, at);
    if (element === undefined) return edits;
    const { id, contentStart, end } = element;
    if (BLANKED.has(id)) {
      edits.push(...emptyElement(at, contentStart, end ?? song.size));
      at = end ?? song.size;
    } else if (WALKED.has(id) || (id === CLUSTER && end === undefined)) {
      at = contentStart;
    } else if (end === undefined) {
      return edits;
    } else {
      at = end;
    }
  }
}

/** A number's length is told by the leading zeros of its first byte. */
const lengthOf = (first: number): number => Math.clz32(first) - 24 + 1;

async function elementAt(song: SongReader, start: number): Promise<Element | undefined> {
  const header = await song.read(start, MAX_ID_BYTES + MAX_SIZE_BYTES);
  const idBytes = lengthOf(header[0] ?? 0);
  const firstOfSize = header[idBytes] ?? 0;
  const sizeBytes = lengthOf(firstOfSize);
  const headerBytes = idBytes + sizeBytes;
  if (idBytes > MAX_ID_BYTES || sizeBytes > MAX_SIZE_BYTES || headerBytes > header.length) {
    return undefined;
  }
  const id = numberOf(header.subarray(0, idBytes));
  // The marker goes before the sum: in eight bytes it lies past what a number holds exactly.
  const withoutMarker = firstOfSize & (0xff >> sizeBytes);
  const size = numberOf([withoutMarker, ...header.subarray(idBytes + 1, headerBytes)]);
  const isUnknown = size === 0x80 ** sizeBytes - 1;
  const contentStart = start + headerBytes;
  return { id, contentStart, end: isUnknown ? undefined : contentStart + size };
}

const numberOf = (bytes: Iterable<number>): number =>
  [...bytes].reduce((value, byte) => value * 0x100 + byte, 0);

/** A `Void` element in place of the one from `start` to `end`, whose content began at `oldContent`. */
function emptyElement(start: number, oldContent: number, end: number): SongEdit[] {
  // `Void`'s one-byte id leaves the size at least the bytes it had, so it always fits.
  const width = Math.min(MAX_SIZE_BYTES, oldContent - start - 1);
  const contentStart = start + 1 + width;
  const header = new Uint8Array(1 + width);
  header[0] = VOID;
  let size = end - contentStart;
  for (let index = width; index > 0; index--) {
    header[index] = size % 0x100;
    size = Math.floor(size / 0x100);
  }
  header[1] = (header[1] ?? 0) | (0x100 >> width);
  return [
    { start, bytes: header },
    { start: contentStart, end },
  ];
}
