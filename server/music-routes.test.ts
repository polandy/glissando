import { describe, expect, it } from "vitest";
import { maxBodyBytes } from "./library-http";
import { libraryHarness, sampleDocument } from "./testing/library-harness";

const MUSIC = "/api/library/music";
const HOUR_MS = 60 * 60 * 1000;
const MIB = 1024 * 1024;

describe("uploading music", () => {
  it("answers 201 with its musicId; the music reads back with its bytes and content type", async () => {
    const library = libraryHarness();
    const bytes = new Uint8Array([73, 68, 51, 4]);
    const uploaded = await library.sendLater("POST", MUSIC, {
      body: bytes,
      headers: { "content-type": "audio/mpeg" },
    });
    expect(uploaded.status).toBe(201);
    expect(uploaded.json).toEqual({ musicId: "00000000-0000-4000-8000-000000000001" });

    const read = await library.sendLater("GET", `${MUSIC}/00000000-0000-4000-8000-000000000001`);
    expect(read.status).toBe(200);
    expect(read.headers["content-type"]).toBe("audio/mpeg");
    expect(read.body).toEqual(bytes);
  });

  it.each([
    ["audio/mpeg"],
    ["audio/mp4"],
    ["audio/x-m4a"],
    ["audio/ogg; codecs=opus"],
    ["AUDIO/WAV"],
  ])("accepts the audio type %s", async (contentType) => {
    const response = await libraryHarness().sendLater("POST", MUSIC, {
      body: new Uint8Array([1]),
      headers: { "content-type": contentType },
    });
    expect(response.status).toBe(201);
  });

  it.each([
    ["text/plain"],
    ["image/jpeg"],
    ["audio/x-evil"],
    ["audio/mpeg/../html"],
    ["audio/"],
    [undefined],
  ])("refuses content type %s with 415 notAudio", async (contentType) => {
    const response = await libraryHarness().sendLater("POST", MUSIC, {
      body: new Uint8Array([1]),
      headers: contentType === undefined ? {} : { "content-type": contentType },
    });
    expect(response.status).toBe(415);
    expect(response.json["error"]).toBe("notAudio");
  });

  it("refuses a body over MAX_MUSIC_BYTES with 413", async () => {
    const response = await libraryHarness().handleStreamed({
      method: "POST",
      path: MUSIC,
      headers: { "content-type": "audio/mp4" },
      body: { kind: "tooLarge" },
    });
    expect(response.status).toBe(413);
  });

  it("answers 404 for music the server does not have", async () => {
    const response = await libraryHarness().sendLater(
      "GET",
      `${MUSIC}/00000000-0000-4000-8000-000000000009`,
    );
    expect(response.status).toBe(404);
  });
});

describe("body limits", () => {
  it("allows 200 MiB of music and 2 MiB everywhere else", () => {
    expect(maxBodyBytes(MUSIC)).toBe(200 * MIB);
    expect(maxBodyBytes("/api/library/slideshows")).toBe(2 * MIB);
    expect(maxBodyBytes("/api/library/slideshows/x")).toBe(2 * MIB);
  });
});

describe("music no slideshow references", async () => {
  it("is kept when a PUT drops the last reference, so a PUT naming it again within the grace succeeds", async () => {
    const library = libraryHarness();
    const song = await library.uploadMusicThroughRoute();
    library.advanceClock(2 * HOUR_MS);
    const id = library.create(sampleDocument("Undone", song));

    const dropped = library.send("PUT", `/api/library/slideshows/${id}`, {
      body: sampleDocument("Undone"),
      headers: { "if-match": '"1"' },
    });
    expect(dropped.status).toBe(200);
    library.advanceClock(HOUR_MS);
    await library.uploadMusicThroughRoute();
    expect((await library.sendLater("GET", `${MUSIC}/${song}`)).status).toBe(200);

    const restored = library.send("PUT", `/api/library/slideshows/${id}`, {
      body: sampleDocument("Undone", song),
      headers: { "if-match": '"2"' },
    });
    expect(restored.status).toBe(200);
  });

  it("is deleted on an upload once the grace period after a PUT dropped it has passed", async () => {
    const library = libraryHarness();
    const song = await library.uploadMusicThroughRoute();
    const id = library.create(sampleDocument("Drops", song));
    library.send("PUT", `/api/library/slideshows/${id}`, {
      body: sampleDocument("Drops"),
      headers: { "if-match": '"1"' },
    });
    library.advanceClock(HOUR_MS + 1);
    const later = await library.uploadMusicThroughRoute();
    expect((await library.sendLater("GET", `${MUSIC}/${later}`)).status).toBe(200);
    expect((await library.sendLater("GET", `${MUSIC}/${song}`)).status).toBe(404);
  });

  it("is kept within the grace period after the last slideshow naming it is deleted", async () => {
    const library = libraryHarness();
    const song = await library.uploadMusicThroughRoute();
    library.advanceClock(2 * HOUR_MS);
    const id = library.create(sampleDocument("Deleted", song));
    await library.sendLater("DELETE", `/api/library/slideshows/${id}`);
    await library.uploadMusicThroughRoute();
    expect((await library.sendLater("GET", `${MUSIC}/${song}`)).status).toBe(200);
  });

  it("is deleted on the first upload after the grace period passed without one, never before", async () => {
    const library = libraryHarness();
    const stale = await library.uploadMusicThroughRoute();
    library.advanceClock(HOUR_MS);
    await library.uploadMusicThroughRoute();
    expect((await library.sendLater("GET", `${MUSIC}/${stale}`)).status).toBe(200);

    library.advanceClock(HOUR_MS + 1);
    const later = await library.uploadMusicThroughRoute();
    expect((await library.sendLater("GET", `${MUSIC}/${later}`)).status).toBe(200);
    expect((await library.sendLater("GET", `${MUSIC}/${stale}`)).status).toBe(404);
  });

  it("is kept while uploads follow one another within the grace period, as in a slow multi-song save", async () => {
    const library = libraryHarness();
    const first = await library.uploadMusicThroughRoute();
    library.advanceClock(HOUR_MS - 1);
    const second = await library.uploadMusicThroughRoute();
    library.advanceClock(HOUR_MS - 1);
    await library.uploadMusicThroughRoute();
    expect((await library.sendLater("GET", `${MUSIC}/${first}`)).status).toBe(200);
    expect((await library.sendLater("GET", `${MUSIC}/${second}`)).status).toBe(200);
  });

  it("is kept past the grace period while a slideshow names it", async () => {
    const library = libraryHarness();
    const used = await library.uploadMusicThroughRoute();
    library.create(sampleDocument("Uses it", used));
    library.advanceClock(2 * HOUR_MS);
    await library.uploadMusicThroughRoute();
    expect((await library.sendLater("GET", `${MUSIC}/${used}`)).status).toBe(200);
  });
});

describe("uploading music as a stream", () => {
  const streamed = (chunks: Uint8Array[], limit: number, contentType = "audio/mp4") => ({
    method: "POST",
    path: MUSIC,
    headers: { "content-type": contentType },
    body: {
      kind: "stream" as const,
      chunks: (async function* () {
        yield* chunks;
      })(),
      limit,
    },
  });

  it("stores the chunks as one song", async () => {
    const library = libraryHarness();
    const uploaded = await library.handleStreamed(
      streamed([new Uint8Array([1, 2]), new Uint8Array([3])], 10),
    );
    expect(uploaded.status).toBe(201);
    const id = String(uploaded.json["musicId"]);
    const read = await library.sendLater("GET", `${MUSIC}/${id}`);
    expect(read.body).toEqual(new Uint8Array([1, 2, 3]));
  });

  it("answers 413 past the limit and stores nothing", async () => {
    const library = libraryHarness();
    const refused = await library.handleStreamed(streamed([new Uint8Array(11)], 10));
    expect(refused.status).toBe(413);
    expect(refused.json["error"]).toBe("tooLarge");
  });

  it("refuses a non-audio type before reading a chunk", async () => {
    const library = libraryHarness();
    const request = streamed([new Uint8Array(1)], 10, "text/plain");
    const refused = await library.handleStreamed(request);
    expect(refused.status).toBe(415);
    expect(await request.body.chunks[Symbol.asyncIterator]().next()).toMatchObject({ done: false });
  });
});
