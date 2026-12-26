import { describe, expect, it } from "vitest";
import {
  asText,
  AUDIO,
  box,
  element,
  id3v1,
  id3v2,
  join,
  latin1,
  MARKER,
  opusStream,
  riff,
  u16,
  u32,
  u32le,
} from "./testing/song-bytes";
import { untagged } from "./testing/untagged";

const zeros = (length: number) => new Uint8Array(length);
const FMT = join("fmt ", u32le(16), zeros(16));

/** Songs as sloppy or interrupted writers leave them. */
describe("an oddly written song", () => {
  it("keeps a WAV's sound whose length was never written, up to the end of the file", async () => {
    const file = riff(FMT, join("data", u32le(0), AUDIO));
    expect(await untagged(file)).toEqual(file);
  });

  it("finds a WAV's sound behind a chunk of odd size without its padding byte", async () => {
    const list = join("LIST", u32le(MARKER.length + 1), MARKER, "!");
    expect(list.length % 2).toBe(1);
    const read = asText(await untagged(riff(FMT, list, join("data", u32le(AUDIO.length), AUDIO))));
    expect(read).toContain(`data${asText(join(u32le(AUDIO.length)))}${asText(AUDIO)}`);
    expect(read).not.toContain(MARKER);
  });

  it("blanks the comments of an Ogg cut off within them", async () => {
    const file = opusStream();
    const secondPage = asText(file).indexOf("OggS", 1);
    const thirdPage = asText(file).indexOf("OggS", secondPage + 1);
    const cut = file.slice(0, thirdPage);
    expect(asText(cut)).toContain(MARKER);

    const read = await untagged(cut);

    expect(read.slice(0, secondPage)).toEqual(cut.slice(0, secondPage));
    expect(asText(read)).not.toContain(MARKER);
  });

  it("takes an APE footer of an impossible size for sound", async () => {
    const file = join(AUDIO, "APETAGEX", u32le(2000), u32le(5), zeros(16).fill(1));
    expect(await untagged(file)).toEqual(file);
  });

  it.each([
    ["a Lyrics3 tag whose size leads elsewhere", join(AUDIO, "000004LYRICS200")],
    ["a Lyrics3 tag without a size", join(AUDIO, "abcdefLYRICS200")],
    ["a Lyrics3 tag larger than the file", join(AUDIO, "999999LYRICS200")],
    ["an older Lyrics3 tag without its beginning", join(AUDIO, "LYRICSEND")],
  ])("takes %s for sound", async (_, file) => {
    expect(await untagged(file)).toEqual(file);
  });

  it("blanks an MP4's last box, whose size of 0 means up to the end", async () => {
    const read = await untagged(
      join(box("ftyp", "M4A "), box("mdat", AUDIO), u32(0), "udta", MARKER),
    );
    expect(asText(read)).toContain(`mdat${asText(AUDIO)}`);
    expect(asText(read).endsWith(`free${"\0".repeat(MARKER.length)}`)).toBe(true);
  });

  it("keeps a fragmented MP4's sample runs, without the tags beside them", async () => {
    const fragment = box(
      "moof",
      box("mfhd", zeros(8)),
      box("traf", box("trun", "runs"), box("udta", MARKER)),
    );
    const read = asText(await untagged(join(box("ftyp", "M4A "), fragment, box("mdat", AUDIO))));
    expect(read).toContain("trunruns");
    expect(read).toContain(asText(AUDIO));
    expect(read).not.toContain(MARKER);
  });

  it("reads no QuickTime fields from an entry of MP4's own version 1", async () => {
    const entry = box("mp4a", zeros(6), u16(1), u16(1), zeros(18), box("esds", "decoder setup"));
    const stsd = box("stsd", [1, 0, 0, 0], u32(1), entry);
    const track = box("trak", box("mdia", box("minf", box("stbl", stsd))));
    const file = join(box("ftyp", "mp42"), box("moov", track));
    expect(await untagged(file)).toEqual(file);
  });

  it("keeps the sample entry of an MP4's picture track as it is", async () => {
    const stsd = box("stsd", zeros(4), u32(1), box("jpeg", zeros(78), "a picture's own fields"));
    const track = box("trak", box("mdia", box("minf", box("stbl", stsd))));
    const file = join(box("ftyp", "M4A "), box("moov", track));
    expect(await untagged(file)).toEqual(file);
  });

  it("blanks a WebM's tags of unknown size up to the end", async () => {
    const tags = join([0x12, 0x54, 0xc3, 0x67, 0xff], MARKER);
    const file = join(element([0x1a, 0x45, 0xdf, 0xa3], latin1("webm")), tags);
    const read = await untagged(file);
    expect(read.slice(0, 9)).toEqual(file.slice(0, 9));
    expect(asText(read)).not.toContain(MARKER);
  });

  it.each([
    ["an id of five bytes", [0x08, 0, 0, 0, 0, 0x80]],
    ["a size of nine bytes", [0xa3, 0, 0, 0, 0, 0, 0, 0, 0, 0]],
  ])("reads nothing into a WebM behind %s, which no element has", async (_, damage) => {
    const tags = element([0x12, 0x54, 0xc3, 0x67], latin1(MARKER));
    const file = join(element([0x1a, 0x45, 0xdf, 0xa3], latin1("webm")), damage, tags);
    expect(await untagged(file)).toEqual(file);
  });

  it("blanks the tags at both ends of a song longer than one read of the file", async () => {
    const long = join(...Array.from({ length: 1000 }, () => AUDIO));
    const read = await untagged(join(id3v2(), long, id3v1()));
    expect(read.slice(id3v2().length, id3v2().length + long.length)).toEqual(long);
    expect(asText(read)).not.toContain(MARKER);
  });
});
