import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { rename } from "node:fs/promises";
import { afterEach, describe, expect, it } from "vitest";
import {
  createMemoryPictureFileStore,
  InvalidPictureNameError,
  openFsPictureFileStore,
  type PictureFileStore,
} from "./picture-files";

const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const PICTURE = new Uint8Array([0xff, 0xd8, 0xff, 1, 2]);
const SHOW = "00000000-0000-4000-8000-000000000001";
const OTHER_SHOW = "00000000-0000-4000-8000-000000000002";

async function* chunked(...parts: Uint8Array[]): AsyncGenerator<Uint8Array> {
  for (const part of parts) yield part;
}

async function* failingAfter(part: Uint8Array): AsyncGenerator<Uint8Array> {
  yield part;
  throw new Error("connection lost");
}

async function collect(stream: AsyncIterable<Uint8Array> | undefined): Promise<number[]> {
  const bytes: number[] = [];
  for await (const chunk of stream ?? []) bytes.push(...chunk);
  return bytes;
}

const directories: string[] = [];
const temporaryDirectory = () => {
  const directory = mkdtempSync(join(tmpdir(), "picture-files-"));
  directories.push(directory);
  return directory;
};
afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true });
});

const implementations: [string, () => Promise<PictureFileStore>][] = [
  ["in-memory", async () => createMemoryPictureFileStore()],
  ["on disk", () => openFsPictureFileStore(temporaryDirectory())],
];

describe.each(implementations)("%s picture files", (_name, open) => {
  it("keeps a received picture under its hash, per slideshow", async () => {
    const store = await open();
    const received = await store.receive(
      SHOW,
      chunked(PICTURE.subarray(0, 2), PICTURE.subarray(2)),
    );
    expect([received.hash, received.size]).toEqual([sha256(PICTURE), PICTURE.byteLength]);
    expect(await store.size(SHOW, received.hash)).toBeUndefined();

    await received.keep();

    expect(await store.size(SHOW, received.hash)).toBe(PICTURE.byteLength);
    expect(await collect(await store.read(SHOW, received.hash))).toEqual([...PICTURE]);
    expect(await store.size(OTHER_SHOW, received.hash)).toBeUndefined();
    expect(await store.read(OTHER_SHOW, received.hash)).toBeUndefined();
  });

  it("keeps nothing of a discarded picture or a failed stream", async () => {
    const store = await open();
    const kept = await store.receive(SHOW, chunked(new Uint8Array([7])));
    await kept.keep();
    const discarded = await store.receive(SHOW, chunked(PICTURE));
    await discarded.discard();
    await expect(store.receive(SHOW, failingAfter(PICTURE))).rejects.toThrow("connection lost");

    expect(await store.size(SHOW, kept.hash)).toBe(1);
    expect(await store.size(SHOW, sha256(PICTURE))).toBeUndefined();
  });

  it("deletes a slideshow's pictures and keeps the others'", async () => {
    const store = await open();
    await (await store.receive(SHOW, chunked(PICTURE))).keep();
    await (await store.receive(OTHER_SHOW, chunked(PICTURE))).keep();

    await store.deleteSlideshow(SHOW);
    await store.deleteSlideshow("00000000-0000-4000-8000-000000000003");

    expect(await store.size(OTHER_SHOW, sha256(PICTURE))).toBe(PICTURE.byteLength);
    expect(await store.size(SHOW, sha256(PICTURE))).toBeUndefined();
  });

  it.each([["../x"], ["."], [".."], ["a/b"], [""]])(
    "refuses the slideshow id %j, which could leave the folder",
    async (slideshowId) => {
      const store = await open();
      await expect(store.receive(slideshowId, chunked(PICTURE))).rejects.toThrow(
        InvalidPictureNameError,
      );
      await expect(store.deleteSlideshow(slideshowId)).rejects.toThrow(InvalidPictureNameError);
    },
  );

  it.each([["../../library.sqlite"], ["A".repeat(64)], ["a".repeat(63)]])(
    "refuses the hash %j",
    async (hash) => {
      const store = await open();
      await expect(store.size(SHOW, hash)).rejects.toThrow(InvalidPictureNameError);
      await expect(store.read(SHOW, hash)).rejects.toThrow(InvalidPictureNameError);
    },
  );
});

describe("picture files on disk", () => {
  it("lie at <folder>/<slideshowId>/<sha256>", async () => {
    const directory = temporaryDirectory();
    const store = await openFsPictureFileStore(directory);
    await (await store.receive(SHOW, chunked(PICTURE))).keep();
    expect(readdirSync(join(directory, SHOW))).toEqual([sha256(PICTURE)]);
  });

  it("syncs a new slideshow folder's parent, the file before the rename and the folder after it", async () => {
    const directory = temporaryDirectory();
    const steps: string[][] = [];
    const store = await openFsPictureFileStore(directory, {
      sync: async (path) => {
        steps.push(["sync", basename(path)]);
      },
      rename: async (from, to) => {
        steps.push(["rename", basename(from), basename(to)]);
        await rename(from, to);
      },
    });
    const received = await store.receive(SHOW, chunked(PICTURE));
    await received.keep();
    const temporary = steps[1]?.[1] ?? "";
    expect(temporary).toMatch(/^upload-.*\.tmp$/);
    expect(steps).toEqual([
      ["sync", basename(directory)],
      ["sync", temporary],
      ["rename", temporary, sha256(PICTURE)],
      ["sync", SHOW],
    ]);

    steps.length = 0;
    const again = new Uint8Array([0xff, 0xd8, 0xff, 3]);
    await (await store.receive(SHOW, chunked(again))).keep();
    expect(steps.map(([step, name]) => [step, name === basename(directory)])).toEqual([
      ["sync", false],
      ["rename", false],
      ["sync", false],
    ]);
  });

  it("removes what an upload cut off by a crash left behind, and keeps the pictures", async () => {
    const directory = temporaryDirectory();
    mkdirSync(join(directory, SHOW), { recursive: true });
    writeFileSync(join(directory, SHOW, "upload-left.tmp"), "half");
    writeFileSync(join(directory, SHOW, sha256(PICTURE)), PICTURE);

    await openFsPictureFileStore(directory);

    expect(existsSync(join(directory, SHOW, sha256(PICTURE)))).toBe(true);
    expect(existsSync(join(directory, SHOW, "upload-left.tmp"))).toBe(false);
  });
});
