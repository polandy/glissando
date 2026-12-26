import { latin1, viewOf, type SongEdit, type SongReader } from "./song-edits";

/** ID3v2 in front of or behind a song, ID3v1 and APE behind it (MP3, AAC, sometimes FLAC). */

const ID3V2_MARKER = "ID3";
/** An ID3v2 footer: the header again, under another name, behind the tag. */
const ID3V2_FOOTER_MARKER = "3DI";
const ID3V2_HEADER_BYTES = 10;
const ID3V2_FLAGS_AT = 5;
const ID3V2_SIZE_AT = 6;
const ID3V2_HAS_FOOTER = 0x10;

const ID3V1_MARKER = "TAG";
const ID3V1_BYTES = 128;

const APE_MARKER = "APETAGEX";
/** An APE tag's header and its footer. */
const APE_EDGE_BYTES = 32;
const APE_SIZE_AT = 12;
const APE_COUNT_AT = 16;
const APE_FLAGS_AT = 20;
const APE_HAS_HEADER = 0x80000000;

/** An ID3v2 size: four bytes of seven bits each. */
const syncsafe = (header: Uint8Array): number =>
  header
    .subarray(ID3V2_SIZE_AT, ID3V2_HEADER_BYTES)
    .reduce((size, byte) => size * 0x80 + (byte & 0x7f), 0);

/** Frames of zeros are padding, and without flags nothing else is read from the tag. */
const blankId3v2 = (start: number, end: number): SongEdit[] => [
  { start: start + ID3V2_FLAGS_AT, end: start + ID3V2_SIZE_AT },
  { start: start + ID3V2_HEADER_BYTES, end },
];

/** The ID3v2 tags a file starts with, and where the song itself begins. */
export async function leadingId3Tags(song: SongReader) {
  const edits: SongEdit[] = [];
  let start = 0;
  for (;;) {
    const header = await song.read(start, ID3V2_HEADER_BYTES);
    if (header.length < ID3V2_HEADER_BYTES || latin1(header.subarray(0, 3)) !== ID3V2_MARKER) {
      return { edits, end: start };
    }
    const hasFooter = ((header[ID3V2_FLAGS_AT] ?? 0) & ID3V2_HAS_FOOTER) !== 0;
    const footer = hasFooter ? ID3V2_HEADER_BYTES : 0;
    const end = Math.min(start + ID3V2_HEADER_BYTES + syncsafe(header) + footer, song.size);
    edits.push(...blankId3v2(start, end));
    start = end;
  }
}

/** The tags behind the song that begins at `songStart`, whatever their order. */
export async function trailingTags(song: SongReader, songStart: number): Promise<SongEdit[]> {
  const edits: SongEdit[] = [];
  let end = song.size;
  for (;;) {
    const tag = await tagEndingAt(song, end, songStart);
    if (tag === undefined) return edits;
    edits.push(...tag.edits);
    end = tag.start;
  }
}

interface TrailingTag {
  readonly start: number;
  readonly edits: readonly SongEdit[];
}

async function tagEndingAt(
  song: SongReader,
  end: number,
  songStart: number,
): Promise<TrailingTag | undefined> {
  const tag =
    (await id3v1EndingAt(song, end)) ??
    (await apeEndingAt(song, end)) ??
    (await id3v2EndingAt(song, end));
  return tag === undefined || tag.start < songStart ? undefined : tag;
}

/** The `length` bytes before `end`, or none when the file holds fewer. */
const before = (song: SongReader, end: number, length: number) =>
  end < length ? Promise.resolve(new Uint8Array(0)) : song.read(end - length, length);

async function id3v1EndingAt(song: SongReader, end: number): Promise<TrailingTag | undefined> {
  const tag = await before(song, end, ID3V1_BYTES);
  if (latin1(tag.subarray(0, ID3V1_MARKER.length)) !== ID3V1_MARKER) return undefined;
  const start = end - ID3V1_BYTES;
  return { start, edits: [{ start: start + ID3V1_MARKER.length, end }] };
}

async function id3v2EndingAt(song: SongReader, end: number): Promise<TrailingTag | undefined> {
  const footer = await before(song, end, ID3V2_HEADER_BYTES);
  if (latin1(footer.subarray(0, 3)) !== ID3V2_FOOTER_MARKER) return undefined;
  const start = end - syncsafe(footer) - 2 * ID3V2_HEADER_BYTES;
  return { start, edits: blankId3v2(start, end) };
}

async function apeEndingAt(song: SongReader, end: number): Promise<TrailingTag | undefined> {
  const footer = await before(song, end, APE_EDGE_BYTES);
  if (latin1(footer.subarray(0, APE_MARKER.length)) !== APE_MARKER) return undefined;
  const fields = viewOf(footer);
  /** The items and the footer. */
  const size = fields.getUint32(APE_SIZE_AT, true);
  if (size < APE_EDGE_BYTES) return undefined;
  const itemsStart = end - size;
  const hasHeader = fields.getUint32(APE_FLAGS_AT, true) >= APE_HAS_HEADER;
  const start = hasHeader ? itemsStart - APE_EDGE_BYTES : itemsStart;
  const footerStart = end - APE_EDGE_BYTES;
  const noItems = (edge: number) => ({ start: edge + APE_COUNT_AT, end: edge + APE_FLAGS_AT });
  return {
    start,
    edits: [
      ...(hasHeader ? [noItems(start)] : []),
      { start: itemsStart, end: footerStart },
      noItems(footerStart),
    ],
  };
}
