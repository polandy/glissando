import { describe, expect, it, vi } from "vitest";
import { createMemoryMusicFileStore } from "../music-files";
import {
  apeTag,
  asText,
  AUDIO,
  box,
  enhancedId3v1,
  flacFile,
  id3v1,
  id3v2,
  join,
  latin1,
  lyrics3v1,
  lyrics3v2,
  MARKER,
  mp4File,
  oggChecksum,
  oggFlacStream,
  opusStream,
  u16,
  u32,
  vorbisStream,
  wavFile,
  webmFile,
  webmFileWithLongSizes,
} from "./testing/song-bytes";
import { collected, untagged } from "./testing/untagged";
import { withoutSongTags } from "./without-song-tags";

/** Every Ogg page of `file` whose checksum does not fit it. */
function brokenPages(file: Uint8Array): number[] {
  const broken: number[] = [];
  let pages = 0;
  for (let at = file.indexOf(0x4f); asText(file.subarray(at, at + 4)) === "OggS"; pages++) {
    const segments = file.subarray(at + 27, at + 27 + (file[at + 26] ?? 0));
    const end = segments.reduce((sum, length) => sum + length, at + 27 + segments.length);
    const page = file.slice(at, end);
    const checksum = new DataView(page.buffer).getUint32(22, true);
    page.fill(0, 22, 26);
    if (oggChecksum(page) !== checksum) broken.push(at);
    at = end;
  }
  expect(pages).toBeGreaterThan(0);
  return broken;
}

const TAGGED_FILES: readonly [string, Uint8Array][] = [
  ["an MP3 with ID3v2, APE and ID3v1 tags", join(id3v2(), AUDIO, apeTag(), id3v1())],
  ["an MP3 with two ID3v2 tags in front", join(id3v2({ footer: true }), id3v2(), AUDIO)],
  ["an MP3 with an ID3v2 tag at its end", join(AUDIO, id3v2({ footer: true }))],
  ["an MP3 with Lyrics3 and ID3v1 tags", join(AUDIO, lyrics3v2(), id3v1())],
  ["an MP3 with the older Lyrics3 tag", join(AUDIO, lyrics3v1(), id3v1())],
  ["an MP3 with an extended ID3v1 tag", join(AUDIO, enhancedId3v1(), id3v1())],
  ["an Ogg Vorbis with tags behind it", join(vorbisStream(), apeTag(), id3v1())],
  ["a WAV with tags behind it", join(wavFile(), apeTag(), id3v1())],
  ["an M4A with tags behind it", join(mp4File(), apeTag(), id3v1())],
  ["a WebM with tags behind it", join(webmFile(), apeTag(), id3v1())],
  ["a FLAC", flacFile()],
  ["a FLAC between ID3 tags", join(id3v2(), flacFile(), id3v1())],
  ["a WAV", wavFile()],
  ["an M4A bought at iTunes", mp4File()],
  ["an Ogg Vorbis", vorbisStream()],
  ["an Ogg Opus", opusStream()],
  ["an Ogg FLAC", oggFlacStream()],
  ["two Ogg streams in a row", join(vorbisStream(1), opusStream(2))],
  ["a WebM", webmFile()],
  ["a WebM with eight-byte sizes", webmFileWithLongSizes()],
];

describe("a song read without its tags", () => {
  it.each(TAGGED_FILES)("%s keeps its length and audio, its tags blank", async (_, file) => {
    expect(asText(file)).toContain(MARKER);

    const read = await untagged(file);

    expect(read).toHaveLength(file.length);
    expect(asText(read)).not.toContain(MARKER);
    const audio = asText(AUDIO.subarray(0, 100));
    expect(asText(read).indexOf(audio)).toBe(asText(file).indexOf(audio));
    expect(asText(read)).toContain(audio);
  });

  it.each(TAGGED_FILES)("%s reads the same in ranges as whole", async (_, file) => {
    const whole = await untagged(file);
    const third = Math.floor(file.length / 3);

    for (const range of [
      { start: 0, end: third },
      { start: 5, end: 2 * third },
      { start: third, end: file.length - 1 },
    ]) {
      expect(await untagged(file, range)).toEqual(whole.slice(range.start, range.end + 1));
    }
  });

  it("leaves the stored file as it is", async () => {
    const store = createMemoryMusicFileStore();
    const file = join(id3v2(), AUDIO);
    const { hash } = store.putSync(file);
    const before = file.slice();

    expect(asText(await collected(await withoutSongTags(store).read(hash)))).not.toContain(MARKER);

    expect(await collected(await store.read(hash))).toEqual(before);
  });

  it.each([
    ["an MP3 without tags", AUDIO],
    ["a file shorter than any tag", latin1("ID")],
    ["an empty file", new Uint8Array(0)],
    ["a WAV cut off in its header", wavFile().subarray(0, 14)],
  ])("%s stays byte for byte", async (_, file) => {
    expect(await untagged(file)).toEqual(file);
  });

  it("answers no file for one the store does not have", async () => {
    const store = withoutSongTags(createMemoryMusicFileStore());
    expect(await store.read("0".repeat(64))).toBeUndefined();
  });

  it("turns ID3v2 frames into padding, so the tag is still skipped by its size", async () => {
    const tag = id3v2();
    const read = await untagged(join(tag, AUDIO));
    expect(read.slice(0, 10)).toEqual(tag.slice(0, 10));
    expect(read.slice(10, tag.length).every((byte) => byte === 0)).toBe(true);
    expect(read.slice(tag.length)).toEqual(AUDIO);
  });

  it.each([
    ["a WAV", wavFile()],
    ["an M4A", mp4File()],
    ["an Ogg", vorbisStream()],
    ["a WebM", webmFile()],
  ])("leaves no letter of an ID3v1 title behind %s", async (_, file) => {
    const read = await untagged(join(file, id3v1()));
    expect(asText(read.slice(file.length))).toBe(`TAG${"\0".repeat(125)}`);
  });

  it("looks through a file for its tags once, however often it is read", async () => {
    const store = createMemoryMusicFileStore();
    const { hash } = store.putSync(vorbisStream());
    const reads = vi.spyOn(store, "read");
    const songs = withoutSongTags(store);
    const whole = await collected(await songs.read(hash));
    expect(reads.mock.calls.length).toBeGreaterThan(1);
    reads.mockClear();

    const range = { start: 40, end: whole.length - 1 };
    expect(await collected(await songs.read(hash, range))).toEqual(whole.slice(40));

    expect(reads.mock.calls).toEqual([[hash, range]]);
  });

  it("turns a FLAC's comments, pictures and application data into padding blocks", async () => {
    const read = await untagged(flacFile());
    const types: number[] = [];
    for (
      let at = 4, last = false;
      !last;
      at += 4 + (read[at + 2] ?? 0) * 256 + (read[at + 3] ?? 0)
    ) {
      types.push((read[at] ?? 0) & 0x7f);
      last = (read[at] ?? 0) >= 0x80;
    }
    expect(types).toEqual([0, 1, 1, 1, 3, 1]);
  });

  it("keeps the boxes an MP4 plays by and turns every other into free space", async () => {
    const file = mp4File();
    const read = asText(await untagged(file));
    for (const kept of ["ftyp", "mdat", "mvhd", "tkhd", "hdlr", "stsd", "mp4a", "stco"]) {
      expect(read.indexOf(kept)).toBe(asText(file).indexOf(kept));
    }
    expect(read).toContain("decoder setup");
    for (const dropped of ["udta", "meta", "ilst", "pinf", "uuid"]) {
      expect(asText(file)).toContain(dropped);
      expect(read).not.toContain(dropped);
    }
  });

  it("finds the sample entry's boxes behind QuickTime's longer sound description", async () => {
    const entry = (version: number, extra: number) =>
      box(
        "mp4a",
        new Uint8Array(6),
        u16(1),
        u16(version),
        new Uint8Array(18 + extra),
        box("esds", "decoder setup"),
        box("pinf", MARKER),
      );
    const file = (sound: Uint8Array) =>
      join(
        box("ftyp", "qt  "),
        box(
          "moov",
          box(
            "trak",
            box("mdia", box("minf", box("stbl", box("stsd", new Uint8Array(4), u32(1), sound)))),
          ),
        ),
      );
    for (const sound of [entry(1, 16), entry(2, 36)]) {
      const read = asText(await untagged(file(sound)));
      expect(read).toContain("decoder setup");
      expect(read).not.toContain(MARKER);
    }
  });

  it("reads on behind an MP4 box with a 64-bit size", async () => {
    const largeAudio = join(u32(1), "mdat", u32(0), u32(16 + AUDIO.length), AUDIO);
    const read = asText(await untagged(join(box("ftyp", "M4A "), largeAudio, box("udta", MARKER))));
    expect(read).toContain(asText(AUDIO));
    expect(read).not.toContain(MARKER);
  });

  it.each([
    ["Vorbis", vorbisStream()],
    ["Opus", opusStream()],
    ["FLAC", oggFlacStream()],
  ])("keeps every page checksum of an Ogg %s right", async (_, file) => {
    expect(brokenPages(file)).toEqual([]);
    expect(brokenPages(await untagged(file))).toEqual([]);
  });

  it("leaves a comment header without comments, its framing bit set, in an Ogg Vorbis", async () => {
    const read = await untagged(vorbisStream());
    const fields = new DataView(read.buffer);
    const vendorAt = asText(read).indexOf("\x03vorbis") + 7;
    const packetEnd = asText(read).indexOf("\x05vorbis setup");
    const secondPage = asText(read).lastIndexOf("OggS", packetEnd);
    const pageHeader = 27 + (read[secondPage + 26] ?? 0);

    expect(read[packetEnd - 1]).toBe(1);
    expect(fields.getUint32(packetEnd - 5, true)).toBe(0);
    expect(fields.getUint32(vendorAt, true)).toBe(packetEnd - 5 - pageHeader - (vendorAt + 4));
  });

  it.each([
    // Void, then a size as long as the rest of the old header allows, up to eight bytes.
    ["four bytes", webmFile(), [0xec, 0x10, 0, 0, MARKER.length]],
    ["eight bytes", webmFileWithLongSizes(), [0xec, 0x01, 0, 0, 0, 0, 0, 0, MARKER.length + 3]],
  ])("empties a WebM's tags as one Void with a size of %s", async (_, file, empty) => {
    const read = await untagged(file);
    const tags = asText(file).indexOf("\x12\x54\xc3\x67");
    expect(tags).toBeGreaterThan(0);
    expect([...read.slice(tags, tags + empty.length)]).toEqual(empty);
    // The element behind the tags is untouched but for its content.
    const behind = file.length - MARKER.length - 2;
    expect(read.slice(behind, behind + 2)).toEqual(file.slice(behind, behind + 2));
  });
});
