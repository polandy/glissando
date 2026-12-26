import { FLAC_BLOCK_HEADER_BYTES, paddingBlock } from "./flac-tags";
import { oggChecksum } from "./ogg-checksum";
import { latin1, viewOf, type SongEdit, type SongReader } from "./song-edits";

export const OGG_MARKER = "OggS";
const PAGE_HEADER_BYTES = 27;
const FLAGS_AT = 5;
const FIRST_PAGE_OF_STREAM = 0x02;
const SERIAL_AT = 14;
const CHECKSUM_AT = 22;
const SEGMENT_COUNT_AT = 26;
/** A segment of this length goes on in the next one; a shorter one ends its packet. */
const FULL_SEGMENT = 255;

/** Blanks one header packet in place; whether the stream's next packet may hold tags too. */
type PacketBlanker = (packet: Uint8Array) => boolean;

const LENGTH_BYTES = 4;
const SPACE = 0x20;

/**
 * Leaves a comment header without comments. The vendor's name, now blank, takes up the whole
 * packet, whose length the pages fix, up to the `trailing` bytes behind the comments.
 */
function blankComments(packet: Uint8Array, nameBytes: number, trailing: number): void {
  const vendorAt = nameBytes + LENGTH_BYTES;
  const vendorBytes = packet.length - vendorAt - LENGTH_BYTES - trailing;
  if (vendorBytes < 0) {
    packet.fill(0, nameBytes);
    return;
  }
  const fields = viewOf(packet);
  fields.setUint32(nameBytes, vendorBytes, true);
  packet.fill(SPACE, vendorAt, vendorAt + vendorBytes);
  fields.setUint32(vendorAt + vendorBytes, 0, true);
}

const VORBIS_NAME_BYTES = 7;
const VORBIS_FRAMING_BYTES = 1;
const OPUS_NAME_BYTES = 8;
const FLAC_COMMENT_BLOCK = 4;
const FLAC_BLOCK_TYPE = 0x7f;
/** The first byte of a FLAC audio packet. */
const FLAC_FRAME_SYNC = 0xff;

const blankVorbis: PacketBlanker = (packet) => {
  blankComments(packet, VORBIS_NAME_BYTES, VORBIS_FRAMING_BYTES);
  return false;
};

const blankOpus: PacketBlanker = (packet) => {
  blankComments(packet, OPUS_NAME_BYTES, 0);
  return false;
};

/** FLAC in Ogg has one metadata block a packet; the comments come first and must be there. */
const blankFlac: PacketBlanker = (packet) => {
  const [first = FLAC_FRAME_SYNC] = packet;
  if (first === FLAC_FRAME_SYNC) return false;
  if ((first & FLAC_BLOCK_TYPE) === FLAC_COMMENT_BLOCK) {
    blankComments(packet, FLAC_BLOCK_HEADER_BYTES, 0);
  } else {
    packet[0] = paddingBlock(first);
    packet.fill(0, FLAC_BLOCK_HEADER_BYTES);
  }
  return true;
};

/** By how a stream's first packet starts. */
const BLANKERS: readonly (readonly [string, PacketBlanker])[] = [
  ["\x01vorbis", blankVorbis],
  ["OpusHead", blankOpus],
  ["\x7fFLAC", blankFlac],
];

interface HeaderStream {
  readonly blank: PacketBlanker;
  /** The packet read so far: its pieces are parts of the pages in `changed`. */
  pieces: Uint8Array[];
}

/** Each page of the file is looked at, as another stream may start behind the first. */
export async function oggTagEdits(song: SongReader, start: number): Promise<SongEdit[]> {
  const changed = new Map<number, Uint8Array>();
  /** The streams whose tags are still to come, by serial number. */
  const streams = new Map<number, HeaderStream>();
  let at = start;
  for (;;) {
    const page = await pageAt(song, at);
    if (page === undefined) break;
    const serial = viewOf(page.bytes).getUint32(SERIAL_AT, true);
    if (((page.bytes[FLAGS_AT] ?? 0) & FIRST_PAGE_OF_STREAM) !== 0) {
      const content = latin1(page.bytes.subarray(page.contentAt, page.contentAt + OPUS_NAME_BYTES));
      const blank = BLANKERS.find(([name]) => content.startsWith(name))?.[1];
      if (blank !== undefined) streams.set(serial, { blank, pieces: [] });
    } else {
      const stream = streams.get(serial);
      if (stream !== undefined) {
        const copy = page.bytes.slice();
        changed.set(at, copy);
        if (!blankHeaders(stream, copy, page.contentAt)) streams.delete(serial);
      }
    }
    at += page.bytes.length;
  }
  // A file cut off within its tags.
  for (const { pieces } of streams.values()) pieces.forEach((piece) => piece.fill(0));
  return [...changed].map(([pageStart, bytes]) => ({
    start: pageStart,
    bytes: withChecksum(bytes),
  }));
}

async function pageAt(song: SongReader, start: number) {
  const header = await song.read(start, PAGE_HEADER_BYTES + FULL_SEGMENT);
  if (latin1(header.subarray(0, OGG_MARKER.length)) !== OGG_MARKER) return undefined;
  const contentAt = PAGE_HEADER_BYTES + (header[SEGMENT_COUNT_AT] ?? 0);
  if (header.length < contentAt) return undefined;
  const length = header
    .subarray(PAGE_HEADER_BYTES, contentAt)
    .reduce((sum, segment) => sum + segment, contentAt);
  return { bytes: await song.read(start, length), contentAt };
}

/** Blanks the header packets that end on this page; whether later pages may hold more of them. */
function blankHeaders(stream: HeaderStream, page: Uint8Array, contentAt: number): boolean {
  let pieceStart = contentAt;
  let segmentEnd = contentAt;
  for (const segment of page.subarray(PAGE_HEADER_BYTES, contentAt)) {
    segmentEnd += segment;
    if (segment === FULL_SEGMENT) continue;
    stream.pieces.push(page.subarray(pieceStart, segmentEnd));
    pieceStart = segmentEnd;
    const mayFollow = blankPieces(stream.blank, stream.pieces);
    stream.pieces = [];
    if (!mayFollow) return false;
  }
  stream.pieces.push(page.subarray(pieceStart, segmentEnd));
  return true;
}

/** Blanks the packet the pieces make up, and writes it back into them. */
function blankPieces(blank: PacketBlanker, pieces: readonly Uint8Array[]): boolean {
  const packet = new Uint8Array(pieces.reduce((sum, piece) => sum + piece.length, 0));
  let written = 0;
  for (const piece of pieces) {
    packet.set(piece, written);
    written += piece.length;
  }
  const mayFollow = blank(packet);
  let read = 0;
  for (const piece of pieces) {
    piece.set(packet.subarray(read, read + piece.length));
    read += piece.length;
  }
  return mayFollow;
}

function withChecksum(page: Uint8Array): Uint8Array {
  const fields = viewOf(page);
  fields.setUint32(CHECKSUM_AT, 0);
  fields.setUint32(CHECKSUM_AT, oggChecksum(page), true);
  return page;
}
