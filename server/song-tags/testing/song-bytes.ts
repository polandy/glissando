/** Song files built by hand, byte by byte, each with `MARKER` wherever its format holds a tag. */

/** What a tag says; no song without its tags holds it. */
export const MARKER = "MARKER-owner@example.org";
/** What a song's audio is made of, which stays as it is. */
export const AUDIO = Uint8Array.from({ length: 300 }, (_, index) => (index * 7) % 251);

/** One character a byte, as the formats spell their names. */
export const asText = (bytes: Uint8Array): string => new TextDecoder("latin1").decode(bytes);

type Part = string | Uint8Array | readonly number[];

export const latin1 = (text: string) => Uint8Array.from(text, (char) => char.charCodeAt(0));

export function join(...parts: readonly Part[]): Uint8Array {
  return Uint8Array.from(
    parts.flatMap((part) => [...(typeof part === "string" ? latin1(part) : part)]),
  );
}

const zeros = (length: number) => new Uint8Array(length);

const uint = (value: number, bytes: number) =>
  Array.from({ length: bytes }, (_, index) => Math.floor(value / 256 ** (bytes - 1 - index)) % 256);
export const u16 = (value: number) => uint(value, 2);
export const u32 = (value: number) => uint(value, 4);
export const u32le = (value: number) => uint(value, 4).reverse();

// ID3 and APE

const syncsafe = (value: number) => [21, 14, 7, 0].map((shift) => (value >> shift) & 0x7f);
const id3Frame = (id: string, body: Uint8Array) => join(id, syncsafe(body.length), [0, 0], body);

const HAS_FOOTER = 0x10;

export function id3v2({ footer = false } = {}): Uint8Array {
  const frames = join(
    id3Frame("TIT2", join([0], MARKER)),
    id3Frame("APIC", join([0], "image/png", [0, 3, 0], MARKER)),
  );
  const rest = join([4, 0, footer ? HAS_FOOTER : 0], syncsafe(frames.length));
  return join("ID3", rest, frames, footer ? join("3DI", rest) : []);
}

export const id3v1 = () => join("TAG", MARKER, zeros(125 - MARKER.length));

/** The older lyrics tag, which only its two names bound. */
export const lyrics3v1 = () => join("LYRICSBEGIN", MARKER, "LYRICSEND");

export function lyrics3v2(): Uint8Array {
  const digits = (value: number, width: number) => String(value).padStart(width, "0");
  const fields = join("LYRICSBEGIN", "EAR", digits(MARKER.length, 5), MARKER);
  return join(fields, digits(fields.length, 6), "LYRICS200");
}

/** The 227 bytes some writers put in front of an ID3v1 tag, for longer names. */
export const enhancedId3v1 = () => join("TAG+", MARKER, zeros(223 - MARKER.length));

export function apeTag(): Uint8Array {
  const item = join(u32le(MARKER.length), u32le(0), "Artist", [0], MARKER);
  const edge = (flags: number) =>
    join("APETAGEX", u32le(2000), u32le(item.length + 32), u32le(1), u32le(flags), zeros(8));
  return join(edge(0xa0000000), item, edge(0x80000000));
}

// FLAC

const flacBlock = (type: number, body: Uint8Array, last = false) =>
  join([type | (last ? 0x80 : 0)], uint(body.length, 3), body);

const vorbisComment = () =>
  join(u32le(MARKER.length), MARKER, u32le(1), u32le(MARKER.length), MARKER);

export const flacFile = () =>
  join(
    "fLaC",
    flacBlock(0, zeros(34)),
    flacBlock(4, vorbisComment()),
    flacBlock(6, latin1(MARKER)),
    flacBlock(2, latin1(MARKER)),
    flacBlock(3, zeros(18)),
    flacBlock(1, latin1(MARKER), true),
    AUDIO,
  );

// RIFF

const chunk = (id: string, body: Uint8Array) =>
  join(id, u32le(body.length), body, body.length % 2 === 1 ? [0] : []);

/** A WAV of these chunks. */
export const riff = (...chunks: readonly Uint8Array[]) => {
  const body = join("WAVE", ...chunks);
  return join("RIFF", u32le(body.length), body);
};

export const wavFile = () =>
  riff(
    chunk("fmt ", zeros(16)),
    chunk("LIST", join("INFO", chunk("IART", latin1(`${MARKER}!`)))),
    chunk("data", AUDIO),
    chunk("id3 ", id3v2()),
  );

// MP4

export const box = (type: string, ...parts: readonly Part[]) => {
  const body = join(...parts);
  return join(u32(body.length + 8), type, body);
};

const fullBox = (type: string, ...parts: readonly Part[]) => box(type, zeros(4), ...parts);

/** An iTunes purchase: tags in `udta`, the buyer in the sample entry's `pinf`. */
export function mp4File(): Uint8Array {
  const udta = box("udta", fullBox("meta", box("ilst", box("ownr", MARKER))), zeros(4));
  const sampleEntry = box(
    "mp4a",
    zeros(6),
    u16(1),
    zeros(20),
    fullBox("esds", "decoder setup"),
    box("pinf", box("schi", box("name", MARKER))),
  );
  const stbl = box("stbl", fullBox("stsd", u32(1), sampleEntry), fullBox("stco", u32(1), u32(40)));
  const minf = box("minf", fullBox("smhd", zeros(4)), stbl);
  const mdia = box("mdia", fullBox("mdhd", zeros(20)), fullBox("hdlr", "    soun"), minf);
  return join(
    box("ftyp", "M4A ", u32(0)),
    box("mdat", AUDIO),
    box(
      "moov",
      fullBox("mvhd", zeros(96)),
      box("trak", fullBox("tkhd", zeros(80)), mdia, udta, box("meta", MARKER)),
      udta,
    ),
    box("free", MARKER),
    box("uuid", zeros(16), MARKER),
  );
}

// Ogg

const OGG_CRC_POLYNOMIAL = 0x04c11db7;

/** The checksum of an Ogg page whose own checksum field is zero, bit by bit. */
export function oggChecksum(page: Uint8Array): number {
  let crc = 0;
  for (const byte of page) {
    crc ^= byte << 24;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x80000000 ? (crc << 1) ^ OGG_CRC_POLYNOMIAL : crc << 1;
    }
  }
  return crc >>> 0;
}

function oggPage(flags: number, serial: number, segments: readonly number[], body: Uint8Array) {
  const page = join("OggS", [0, flags], zeros(8), u32le(serial), u32le(0), u32le(0), [
    segments.length,
    ...segments,
  ]);
  const whole = join(page, body);
  whole.set(u32le(oggChecksum(whole)), 22);
  return whole;
}

const lacing = (length: number) => [
  ...Array.from({ length: Math.floor(length / 255) }, () => 255),
  length % 255,
];

const FIRST_PAGE = 2;

/** A stream whose comment packet starts on one page and ends on the next, before `rest`. */
function oggStream(
  serial: number,
  identification: Uint8Array,
  comments: Uint8Array,
  ...rest: readonly Uint8Array[]
): Uint8Array {
  const segments = lacing(comments.length);
  if (segments.length < 2) throw new Error("the comment packet is too short to span two pages");
  const after = join(...rest);
  return join(
    oggPage(FIRST_PAGE, serial, lacing(identification.length), identification),
    oggPage(0, serial, segments.slice(0, 1), comments.subarray(0, 255)),
    oggPage(
      1,
      serial,
      [...segments.slice(1), ...rest.flatMap((packet) => lacing(packet.length))],
      join(comments.subarray(255), after),
    ),
  );
}

const longComment = () =>
  join(u32le(MARKER.length), MARKER, u32le(1), u32le(300), zeros(300 - MARKER.length), MARKER);

export const vorbisStream = (serial = 1) =>
  oggStream(
    serial,
    join([1], "vorbis", zeros(23)),
    join([3], "vorbis", longComment(), [1]),
    join([5], "vorbis setup"),
    AUDIO,
  );

export const opusStream = (serial = 1) =>
  oggStream(serial, join("OpusHead", zeros(11)), join("OpusTags", longComment()), AUDIO);

export const oggFlacStream = (serial = 1) =>
  oggStream(
    serial,
    join([0x7f], "FLAC", [1, 0, 0, 2], "fLaC", flacBlock(0, zeros(34))),
    flacBlock(4, longComment()),
    flacBlock(6, latin1(MARKER), true),
    join([0xff, 0xf8], AUDIO),
  );

// WebM

const UNKNOWN_SIZE = 0xff;
/** An element with a one-byte size. */
export const element = (id: readonly number[], body: Uint8Array) =>
  join(id, [0x80 | body.length], body);

/** An element with an eight-byte size, as ffmpeg writes the long ones. */
const longElement = (id: readonly number[], body: Uint8Array) =>
  join(id, [0x01], uint(body.length, 7), body);

const SEGMENT = [0x18, 0x53, 0x80, 0x67];
const CLUSTER = [0x1f, 0x43, 0xb6, 0x75];
const TAGS = [0x12, 0x54, 0xc3, 0x67];

/** As a browser records it: a segment and a cluster of unknown size, `Tags` after them. */
export const webmFile = () => webmWith(element);

/** As ffmpeg writes it: the sizes of the long elements in eight bytes. */
export const webmFileWithLongSizes = () => webmWith(longElement);

const webmWith = (outer: typeof element) =>
  join(
    element([0x1a, 0x45, 0xdf, 0xa3], latin1("webm")),
    SEGMENT,
    [UNKNOWN_SIZE],
    outer([0x15, 0x49, 0xa9, 0x66], element([0x7b, 0xa9], latin1(MARKER))),
    outer(
      [0x16, 0x54, 0xae, 0x6b],
      element([0xae], join(element([0xd7], join(u16(1))), element([0x53, 0x6e], latin1(MARKER)))),
    ),
    CLUSTER,
    [UNKNOWN_SIZE],
    element([0xa3], AUDIO.subarray(0, 100)),
    outer(TAGS, latin1(MARKER)),
    element([0xec], latin1(MARKER)),
  );
