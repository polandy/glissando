import { describe, expect, it, vi } from "vitest";
import { libraryHarness, sampleDocument } from "./testing/library-harness";
import { shareOf } from "./testing/shared-library";
import { asText, AUDIO, id3v1, id3v2, join, MARKER } from "./song-tags/testing/song-bytes";

const SONG = join(id3v2(), AUDIO, id3v1());
const JSON_BODY = { body: {} };

/** A shared slideshow with one tagged song, and a TV showing it. */
async function sharedSong() {
  const library = libraryHarness();
  const musicId = await library.uploadMusicThroughRoute(SONG, "audio/mpeg");
  const id = library.create(sampleDocument("Song", musicId));
  const token = String(library.send("POST", shareOf(id), JSON_BODY).json["token"]);
  return { library, musicId, path: `/api/share/${token}/songs/0` };
}

const text = (body: unknown) => asText(body as Uint8Array);

describe("a shared song's tags", () => {
  it("reach no recipient, and the audio is unchanged", async () => {
    const { library, path } = await sharedSong();

    const response = await library.sendLater("GET", path);

    expect(response.status).toBe(200);
    expect(text(SONG)).toContain(MARKER);
    expect(text(response.body)).not.toContain(MARKER);
    expect(text(response.body).indexOf(text(AUDIO))).toBe(id3v2().length);
    expect(text(response.body)).toHaveLength(SONG.length);
  });

  it("reach no recipient who asks for a range", async () => {
    const { library, path } = await sharedSong();
    const end = id3v2().length + 9;

    const response = await library.sendLater("GET", path, { headers: { range: `bytes=0-${end}` } });

    expect(response.status).toBe(206);
    expect(response.headers["content-range"]).toBe(`bytes 0-${end}/${SONG.length}`);
    expect(text(response.body)).not.toContain(MARKER);
    expect(text(response.body).endsWith(text(AUDIO.subarray(0, 10)))).toBe(true);
  });

  it("are looked for once, not at each request", async () => {
    const { library, path } = await sharedSong();
    await library.sendLater("GET", path);
    const reads = vi.spyOn(library.musicFiles, "read");

    const response = await library.sendLater("GET", path, { headers: { range: "bytes=0-99" } });

    expect(text(response.body)).not.toContain(MARKER);
    expect(reads).toHaveBeenCalledTimes(1);
  });

  it("stay in the song behind the sign-in, whose ETag a recipient's never equals", async () => {
    const { library, musicId, path } = await sharedSong();
    const own = await library.sendLater("GET", `/api/library/music/${musicId}`);
    expect(text(own.body)).toBe(text(SONG));

    const etag = own.headers["etag"] ?? "";
    const shared = await library.sendLater("GET", path, { headers: { "if-none-match": etag } });

    expect(shared.status).toBe(200);
    const again = await library.sendLater("GET", path, {
      headers: { "if-none-match": shared.headers["etag"] ?? "" },
    });
    expect(again.status).toBe(304);
  });
});
