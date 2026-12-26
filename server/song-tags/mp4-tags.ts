import { latin1, latin1Bytes, viewOf, type SongEdit, type SongReader } from "./song-edits";

const types = (names: string): ReadonlySet<string> => new Set(names.split(" "));

/** The boxes an MP4 (M4A) may start with, by which it is recognised. */
export const MP4_FIRST_BOXES = types("ftyp styp moov mdat free skip wide");

const FILE = "";
const SAMPLE_DESCRIPTIONS = "/moov/trak/mdia/minf/stbl/stsd";
const SOUND_ENTRY = "sound entry";

/**
 * Everything an MP4 plays by: the boxes kept as they are, by the path of the box around them. A box
 * that is neither named here nor on such a path, `udta` or `meta` for one, may name someone.
 */
const KEPT_BOXES: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  [FILE, types("ftyp styp mdat sidx mfra")],
  ["/moov", types("mvhd iods mvex")],
  ["/moov/trak", types("tkhd edts tref")],
  ["/moov/trak/mdia", types("mdhd hdlr elng")],
  ["/moov/trak/mdia/minf", types("smhd vmhd nmhd gmhd hdlr dinf")],
  [
    "/moov/trak/mdia/minf/stbl",
    types("stts ctts cslg stss stsc stsz stz2 stco co64 sdtp sbgp sgpd subs saiz saio"),
  ],
  ["/moof", types("mfhd")],
  ["/moof/traf", types("tfhd tfdt trun sdtp sbgp sgpd subs saiz saio senc")],
  // How the sound is coded; an iTunes purchase names its buyer beside these, in `pinf`.
  [SOUND_ENTRY, types("esds wave chan btrt srat alac dOps dfLa dac3 dec3")],
]);

/** Sample entries laid out as sound; another track's (a cover, chapters) is kept as it is. */
const SOUND_ENTRIES = types("mp4a alac Opus fLaC ac-3 ec-3");

/** The box every reader skips. */
const EMPTY_BOX = latin1Bytes("free");
const BOX_HEADER_BYTES = 8;
const LARGE_HEADER_BYTES = 16;
/** A size of 1: the size follows the type as 64 bits. A size of 0: up to the end of the parent. */
const LARGE_SIZE = 1;
const SIZE_TO_THE_END = 0;

interface Mp4Box {
  readonly type: string;
  readonly contentStart: number;
  readonly end: number;
}

export const mp4TagEdits = (song: SongReader, start: number): Promise<SongEdit[]> =>
  editsWithin(song, FILE, start, song.size);

/** The edits that empty each box from `start` to `end` that is not kept inside the box at `path`. */
async function editsWithin(
  song: SongReader,
  path: string,
  start: number,
  end: number,
): Promise<SongEdit[]> {
  const edits: SongEdit[] = [];
  let at = start;
  while (at < end) {
    const box = await boxAt(song, at, end);
    if (box === undefined) return [...edits, { start: at, end }];
    const boxPath = `${path}/${box.type}`;
    if (boxPath === SAMPLE_DESCRIPTIONS) {
      edits.push(...(await sampleDescriptionEdits(song, box)));
    } else if (KEPT_BOXES.has(boxPath)) {
      edits.push(...(await editsWithin(song, boxPath, box.contentStart, box.end)));
    } else if (!KEPT_BOXES.get(path)?.has(box.type)) {
      edits.push(
        { start: at + BOX_HEADER_BYTES - EMPTY_BOX.length, bytes: EMPTY_BOX },
        { start: box.contentStart, end: box.end },
      );
    }
    at = box.end;
  }
  return edits;
}

/** The box at `start`, cut off where its parent ends; undefined for bytes that are no box. */
async function boxAt(
  song: SongReader,
  start: number,
  parentEnd: number,
): Promise<Mp4Box | undefined> {
  const header = await song.read(start, LARGE_HEADER_BYTES);
  if (start + BOX_HEADER_BYTES > parentEnd) return undefined;
  const fields = viewOf(header);
  const shortSize = fields.getUint32(0);
  const isLarge = shortSize === LARGE_SIZE && header.length === LARGE_HEADER_BYTES;
  const headerBytes = isLarge ? LARGE_HEADER_BYTES : BOX_HEADER_BYTES;
  const size = isLarge ? Number(fields.getBigUint64(BOX_HEADER_BYTES)) : shortSize;
  if (size !== SIZE_TO_THE_END && size < headerBytes) return undefined;
  const end = size === SIZE_TO_THE_END ? parentEnd : Math.min(start + size, parentEnd);
  const type = latin1(header.subarray(4, BOX_HEADER_BYTES));
  return { type, contentStart: start + headerBytes, end };
}

/** Version and flags, then the number of entries. */
const SAMPLE_DESCRIPTIONS_FIELDS_BYTES = 8;
/** A sound entry's fields before its boxes, by the version QuickTime gives them. */
const SOUND_ENTRY_VERSION_AT = 8;
const SOUND_ENTRY_FIELDS_BYTES = 28;
const QUICKTIME_EXTRA_FIELDS_BYTES: ReadonlyMap<number, number> = new Map([
  [1, 16],
  [2, 36],
]);

async function sampleDescriptionEdits(song: SongReader, table: Mp4Box): Promise<SongEdit[]> {
  const edits: SongEdit[] = [];
  // In a table of version 1 the entry's version 1 is MP4's own, without QuickTime's extra fields.
  const [tableVersion] = await song.read(table.contentStart, 1);
  let at = table.contentStart + SAMPLE_DESCRIPTIONS_FIELDS_BYTES;
  while (at < table.end) {
    const entry = await boxAt(song, at, table.end);
    if (entry === undefined) return edits;
    if (SOUND_ENTRIES.has(entry.type)) {
      const version = await song.read(entry.contentStart + SOUND_ENTRY_VERSION_AT, 2);
      const extra =
        tableVersion === 0 && version.length === 2
          ? (QUICKTIME_EXTRA_FIELDS_BYTES.get(viewOf(version).getUint16(0)) ?? 0)
          : 0;
      const boxesStart = entry.contentStart + SOUND_ENTRY_FIELDS_BYTES + extra;
      edits.push(...(await editsWithin(song, SOUND_ENTRY, boxesStart, entry.end)));
    }
    at = entry.end;
  }
  return edits;
}
