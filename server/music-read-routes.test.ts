import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { libraryHarness, sampleDocument } from "./testing/library-harness";
import { parseRange } from "./music-read";

const MUSIC = "/api/library/music";
const HOUR_MS = 60 * 60 * 1000;
const SONG = Uint8Array.from({ length: 100 }, (_, index) => index);
const ETAG = `"${createHash("sha256").update(SONG).digest("hex")}"`;

async function uploaded() {
  const library = libraryHarness();
  const id = await library.uploadMusicThroughRoute(SONG, "audio/mpeg");
  const read = (headers: Record<string, string> = {}, method = "GET") =>
    library.sendLater(method, `${MUSIC}/${id}`, { headers });
  return { library, id, read };
}

describe("reading music", () => {
  it("answers 200 with the whole file, Accept-Ranges and an ETag from its hash", async () => {
    const { read } = await uploaded();
    const response = await read();
    expect(response.status).toBe(200);
    expect(response.body).toEqual(SONG);
    expect(response.headers).toMatchObject({
      "accept-ranges": "bytes",
      "content-type": "audio/mpeg",
      etag: ETAG,
    });
  });

  it("answers a range with 206, its bytes and Content-Range", async () => {
    const { read } = await uploaded();
    const response = await read({ range: "bytes=10-19" });
    expect(response.status).toBe(206);
    expect(response.headers["content-range"]).toBe("bytes 10-19/100");
    expect(response.body).toEqual(SONG.slice(10, 20));
  });

  it.each([
    ["bytes=90-", 90, 99],
    ["bytes=-5", 95, 99],
    ["bytes=95-500", 95, 99],
    ["bytes=0-0", 0, 0],
  ])("answers %s with 206 for bytes %i to %i", async (range, start, end) => {
    const { read } = await uploaded();
    const response = await read({ range });
    expect(response.status).toBe(206);
    expect(response.headers["content-range"]).toBe(`bytes ${start}-${end}/100`);
    expect(response.body).toEqual(SONG.slice(start, end + 1));
  });

  it.each([
    ["bytes=100-"],
    ["bytes=200-300"],
    ["bytes=20-10"],
    ["bytes=-0"],
    ["bytes=x-y"],
    ["bytes=-"],
  ])("answers %s with 416 and the size in Content-Range", async (range) => {
    const { read } = await uploaded();
    const response = await read({ range });
    expect(response.status).toBe(416);
    expect(response.headers["content-range"]).toBe("bytes */100");
  });

  it.each([["items=0-5"], ["bytes=0-1,5-6"]])("answers %s with the whole file", async (range) => {
    const { read } = await uploaded();
    const response = await read({ range });
    expect(response.status).toBe(200);
    expect(response.body).toEqual(SONG);
  });

  it("answers HEAD with the headers and the length, no body", async () => {
    const { read } = await uploaded();
    const response = await read({}, "HEAD");
    expect(response.status).toBe(200);
    expect(response.headers["content-length"]).toBe("100");
    expect(response.headers["accept-ranges"]).toBe("bytes");
    expect(response.text).toBe("");
  });

  it("answers HEAD of a range with 206", async () => {
    const { read } = await uploaded();
    const response = await read({ range: "bytes=0-9" }, "HEAD");
    expect([response.status, response.headers["content-length"]]).toEqual([206, "10"]);
  });

  it.each([[ETAG], [`W/${ETAG}`], [`"other", ${ETAG}`], ["*"]])(
    "answers If-None-Match %s with 304 and no body",
    async (match) => {
      const { read } = await uploaded();
      const response = await read({ "if-none-match": match });
      expect(response.status).toBe(304);
      expect(response.headers["etag"]).toBe(ETAG);
      expect(response.text).toBe("");
    },
  );

  it("answers 200 when If-None-Match names another file", async () => {
    const { read } = await uploaded();
    expect((await read({ "if-none-match": '"other"' })).status).toBe(200);
  });

  it("answers 404 when the row's file is missing", async () => {
    const { library, id, read } = await uploaded();
    const hash = library.repository.findMusic(id)?.hash ?? "";
    await library.musicFiles.delete(hash);
    expect((await read()).status).toBe(404);
  });
});

describe("a shared song with Range", () => {
  it("answers a range with 206, kept a day", async () => {
    const library = libraryHarness();
    const music = await library.uploadMusicThroughRoute(SONG);
    library.create(sampleDocument("Shared", music));
    const id = library.create(sampleDocument("Shared", music));
    const token = String(
      library.send("POST", `/api/library/slideshows/${id}/share`, { body: {} }).json["token"],
    );
    const response = await library.sendLater("GET", `/api/share/${token}/songs/0`, {
      headers: { range: "bytes=0-3" },
    });
    expect(response.status).toBe(206);
    expect(response.body).toEqual(SONG.slice(0, 4));
    expect(response.headers["cache-control"]).toBe("private, max-age=86400");
  });
});

describe("a song's file when its row is deleted", () => {
  const OTHER = new Uint8Array([9, 9, 9]);

  it("is deleted with the last row that has its hash", async () => {
    const library = libraryHarness();
    const stale = await library.uploadMusicThroughRoute(OTHER);
    const hash = library.repository.findMusic(stale)?.hash ?? "";
    library.advanceClock(HOUR_MS + 1);
    await library.uploadMusicThroughRoute(SONG);
    expect(library.repository.findMusic(stale)).toBeUndefined();
    expect(await library.musicFiles.exists(hash)).toBe(false);
  });

  it("is kept while another row has the same hash", async () => {
    const library = libraryHarness();
    const first = await library.uploadMusicThroughRoute(SONG);
    const hash = library.repository.findMusic(first)?.hash ?? "";
    library.advanceClock(HOUR_MS - 1);
    const second = await library.uploadMusicThroughRoute(SONG);
    library.create(sampleDocument("Keeps", second));
    library.advanceClock(2 * HOUR_MS);
    await library.uploadMusicThroughRoute(OTHER);
    expect(library.repository.findMusic(first)).toBeUndefined();
    expect(await library.musicFiles.exists(hash)).toBe(true);
    expect((await library.sendLater("GET", `${MUSIC}/${second}`)).body).toEqual(SONG);
  });
});

describe("an upload over the limit", () => {
  it("answers 413, writes no file and no row", async () => {
    const library = libraryHarness();
    const refused = await library.handleStreamed({
      method: "POST",
      path: MUSIC,
      headers: { "content-type": "audio/mp4" },
      body: {
        kind: "stream",
        chunks: (async function* () {
          yield new Uint8Array(6);
          yield new Uint8Array(6);
        })(),
        limit: 10,
      },
    });
    expect(refused.status).toBe(413);
    expect(await library.musicFiles.exists("0".repeat(64))).toBe(false);
    expect(library.repository.unreferencedMusicUploadedBefore(Number.MAX_SAFE_INTEGER)).toEqual([]);
  });
});

describe("parseRange", () => {
  it("is whole without a header", () => {
    expect(parseRange(undefined, 10)).toEqual({ kind: "whole" });
  });

  it("cannot satisfy any range of an empty file", () => {
    expect(parseRange("bytes=0-", 0)).toEqual({ kind: "unsatisfiable" });
    expect(parseRange("bytes=-1", 0)).toEqual({ kind: "unsatisfiable" });
  });
});
