import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { maxBodyBytes } from "./library-http";
import {
  createMemoryPictureFileStore,
  openFsPictureFileStore,
  type PictureFileStore,
} from "./picture-files";
import { libraryHarness } from "./testing/library-harness";

const MIB = 1024 * 1024;
const GIB = 1024 * MIB;
const JPEG_START = [0xff, 0xd8, 0xff];

/** `length` bytes that start like a JPEG; `fill` makes each picture differ. */
function jpeg(fill: number, length = 16): Uint8Array {
  const bytes = new Uint8Array(length).fill(fill);
  bytes.set(JPEG_START);
  return bytes;
}

const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const picturePath = (slideshowId: string, hash: string) =>
  `/api/library/slideshows/${slideshowId}/pictures/${hash}`;

async function* chunksOf(bytes: Uint8Array): AsyncGenerator<Uint8Array> {
  yield bytes;
}

const directories: string[] = [];
const temporaryDirectory = () => {
  const directory = mkdtempSync(join(tmpdir(), "picture-routes-"));
  directories.push(directory);
  return directory;
};
afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true });
});

function setUp(pictureFiles?: PictureFileStore) {
  const library = libraryHarness(pictureFiles);
  const slideshowId = library.create();
  const put = (bytes: Uint8Array, hash = sha256(bytes), id = slideshowId) =>
    library.sendLater("PUT", picturePath(id, hash), {
      body: bytes,
      headers: { "content-type": "image/jpeg" },
    });
  return { library, slideshowId, put };
}

describe("storing a slideshow's picture files", () => {
  it("stores a JPEG under its hash and answers 201, then 200", async () => {
    const { library, slideshowId, put } = setUp();
    const bytes = jpeg(1);

    expect((await put(bytes)).status).toBe(201);
    expect((await put(bytes)).status).toBe(200);

    expect(library.repository.listPictures(slideshowId)).toEqual([
      { slideshowId, sha256: sha256(bytes), bytes: bytes.byteLength, createdAt: library.now() },
    ]);
    expect(await library.pictureFiles.size(slideshowId, sha256(bytes))).toBe(bytes.byteLength);
  });

  it("refuses bytes that are not a JPEG", async () => {
    const { library, slideshowId, put } = setUp();
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);

    for (const bytes of [png, new Uint8Array([0xff, 0xd8]), new Uint8Array([])]) {
      const response = await put(bytes);
      expect(response.status).toBe(400);
      expect(response.json["error"]).toBe("notAJpeg");
    }
    expect((await put(jpeg(1))).status).toBe(201);
    expect(library.repository.listPictures(slideshowId)).toHaveLength(1);
  });

  it("refuses a body larger than the limit", async () => {
    const { library, slideshowId, put } = setUp();
    expect(maxBodyBytes(picturePath(slideshowId, sha256(jpeg(1))))).toBe(8 * MIB);
    const largest = jpeg(1, 8 * MIB);
    expect((await put(largest)).status).toBe(201);

    const tooLarge = jpeg(2, 8 * MIB + 1);
    const streamed = await library.handleStreamed({
      method: "PUT",
      path: picturePath(slideshowId, sha256(tooLarge)),
      headers: {},
      body: { kind: "stream", chunks: chunksOf(tooLarge), limit: 8 * MIB },
    });
    expect(streamed.status).toBe(413);
    expect(streamed.json["error"]).toBe("tooLarge");
    const unread = await library.handleStreamed({
      method: "PUT",
      path: picturePath(slideshowId, sha256(tooLarge)),
      headers: {},
      body: { kind: "tooLarge" },
    });
    expect(unread.status).toBe(413);
    expect(library.repository.listPictures(slideshowId).map((row) => row.sha256)).toEqual([
      sha256(largest),
    ]);
  });

  it("refuses a body whose hash differs from the path", async () => {
    const { library, slideshowId, put } = setUp();
    const otherHash = sha256(jpeg(2));

    const response = await put(jpeg(1), otherHash);

    expect(response.status).toBe(422);
    expect(response.json["error"]).toBe("hashMismatch");
    expect(library.repository.listPictures(slideshowId)).toEqual([]);
    expect(await library.pictureFiles.size(slideshowId, otherHash)).toBeUndefined();
    expect(await library.pictureFiles.size(slideshowId, sha256(jpeg(1)))).toBeUndefined();
  });

  it("answers 404 for an unknown slideshow", async () => {
    const { library, put } = setUp();
    const unknown = "00000000-0000-4000-8000-000000000099";

    const response = await put(jpeg(1), undefined, unknown);

    expect(response.status).toBe(404);
    expect(response.json["error"]).toBe("notFound");
    expect(library.repository.listPictures(unknown)).toEqual([]);
  });

  it("refuses when the slideshow's quota would be passed", async () => {
    const { library, slideshowId, put } = setUp();
    const picture = jpeg(1);
    library.repository.insertPicture({
      slideshowId,
      sha256: "a".repeat(64),
      bytes: 2 * GIB - picture.byteLength,
      createdAt: library.now(),
    });
    expect((await put(picture)).status).toBe(201);

    const response = await put(jpeg(2, 3));

    expect(response.status).toBe(507);
    expect(response.json["error"]).toBe("quotaExceeded");
    expect(library.repository.listPictures(slideshowId)).toHaveLength(2);
    expect(await library.pictureFiles.size(slideshowId, sha256(jpeg(2, 3)))).toBeUndefined();
    expect((await put(picture)).status).toBe(200);
  });

  it("refuses a path that is not a hash", async () => {
    const { library, slideshowId, put } = setUp();
    const bytes = jpeg(1);
    for (const hash of ["..", "%2e%2e", sha256(bytes).toUpperCase(), sha256(bytes).slice(1)]) {
      const response = await put(bytes, hash);
      expect(response.status).toBe(404);
    }
    const nested = await library.sendLater(
      "PUT",
      `${picturePath(slideshowId, sha256(bytes))}/more`,
      { body: bytes },
    );
    expect(nested.status).toBe(404);
    expect(library.repository.listPictures(slideshowId)).toEqual([]);
    expect((await put(bytes)).status).toBe(201);
  });
});

describe("a picture row and its file out of step", () => {
  it("stores the file again when its row is there but its file is not", async () => {
    const { library, slideshowId, put } = setUp();
    const bytes = jpeg(1);
    const hash = sha256(bytes);
    const createdAt = library.now() - 1;
    library.repository.insertPicture({ slideshowId, sha256: hash, bytes: 16, createdAt });
    expect((await library.sendLater("HEAD", picturePath(slideshowId, hash))).status).toBe(404);

    expect((await put(bytes)).status).toBe(201);

    expect((await library.sendLater("HEAD", picturePath(slideshowId, hash))).status).toBe(200);
    expect(library.repository.listPictures(slideshowId)).toEqual([
      { slideshowId, sha256: hash, bytes: 16, createdAt },
    ]);
  });

  it("answers 404 for a file shorter than its row, and a PUT of the bytes restores it", async () => {
    const directory = temporaryDirectory();
    const { library, slideshowId, put } = setUp(await openFsPictureFileStore(directory));
    const bytes = jpeg(1);
    const hash = sha256(bytes);
    const createdAt = library.now() - 1;
    library.repository.insertPicture({ slideshowId, sha256: hash, bytes: 16, createdAt });
    mkdirSync(join(directory, slideshowId), { recursive: true });
    writeFileSync(join(directory, slideshowId, hash), bytes.subarray(0, 4));
    expect((await library.sendLater("HEAD", picturePath(slideshowId, hash))).status).toBe(404);
    expect((await library.sendLater("GET", picturePath(slideshowId, hash))).status).toBe(404);

    expect((await put(bytes)).status).toBe(201);

    const head = await library.sendLater("HEAD", picturePath(slideshowId, hash));
    expect(head.status).toBe(200);
    expect(head.headers["content-length"]).toBe("16");
    const read = await library.sendLater("GET", picturePath(slideshowId, hash));
    expect(read.body).toEqual(bytes);
    expect(library.repository.listPictures(slideshowId)).toEqual([
      { slideshowId, sha256: hash, bytes: 16, createdAt },
    ]);
  });

  it("keeps no row when the file cannot be kept", async () => {
    const memory = createMemoryPictureFileStore();
    const failingKeep: PictureFileStore = {
      ...memory,
      async receive(slideshowId, chunks) {
        const received = await memory.receive(slideshowId, chunks);
        return { ...received, keep: () => Promise.reject(new Error("disk full")) };
      },
    };
    const { library, slideshowId, put } = setUp(failingKeep);

    await expect(put(jpeg(1))).rejects.toThrow("disk full");

    expect(library.repository.findSlideshow(slideshowId)).toBeDefined();
    expect(library.repository.listPictures(slideshowId)).toEqual([]);
  });

  it("deletes the slideshow and logs it when its picture folder cannot be deleted", async () => {
    const memory = createMemoryPictureFileStore();
    const failingDelete: PictureFileStore = {
      ...memory,
      deleteSlideshow: () => Promise.reject(new Error("busy")),
    };
    const { library, slideshowId } = setUp(failingDelete);

    const deleted = await library.sendLater("DELETE", `/api/library/slideshows/${slideshowId}`);

    expect(deleted.status).toBe(204);
    expect(library.repository.findSlideshow(slideshowId)).toBeUndefined();
    expect(library.logged).toContain(
      `picture files of slideshow ${slideshowId} not deleted: Error: busy`,
    );
  });
});

describe("reading a slideshow's picture files", () => {
  it("HEAD tells whether a picture is there", async () => {
    const { library, slideshowId, put } = setUp();
    const bytes = jpeg(1);
    const path = picturePath(slideshowId, sha256(bytes));
    expect((await library.sendLater("HEAD", path)).status).toBe(404);

    await put(bytes);
    const head = await library.sendLater("HEAD", path);

    expect(head.status).toBe(200);
    expect(head.headers["content-length"]).toBe(String(bytes.byteLength));
    expect(head.text).toBe("");
  });

  it("GET returns the bytes as image/jpeg", async () => {
    const { library, slideshowId, put } = setUp();
    const bytes = jpeg(1);
    await put(bytes);

    const read = await library.sendLater("GET", picturePath(slideshowId, sha256(bytes)));

    expect(read.status).toBe(200);
    expect(read.headers["content-type"]).toBe("image/jpeg");
    expect(read.headers["cache-control"]).toBe("private, max-age=31536000, immutable");
    expect(read.body).toEqual(bytes);
    const otherSlideshow = library.create();
    const elsewhere = await library.sendLater("GET", picturePath(otherSlideshow, sha256(bytes)));
    expect(elsewhere.status).toBe(404);
  });

  it("deleting a slideshow removes its pictures and files", async () => {
    const { library, slideshowId, put } = setUp();
    const kept = library.create();
    const bytes = jpeg(1);
    await put(bytes);
    await put(bytes, undefined, kept);
    expect(await library.pictureFiles.size(slideshowId, sha256(bytes))).toBe(bytes.byteLength);

    const deleted = await library.sendLater("DELETE", `/api/library/slideshows/${slideshowId}`);

    expect(deleted.status).toBe(204);
    expect(library.repository.listPictures(kept)).toHaveLength(1);
    expect(await library.pictureFiles.size(kept, sha256(bytes))).toBe(bytes.byteLength);
    expect(library.repository.listPictures(slideshowId)).toEqual([]);
    expect(await library.pictureFiles.size(slideshowId, sha256(bytes))).toBeUndefined();
  });
});
