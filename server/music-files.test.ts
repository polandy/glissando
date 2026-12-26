import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { readdir, rename } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  createMemoryMusicFileStore,
  InvalidMusicHashError,
  isMusicHash,
  openFsMusicFileStore,
  type MusicFileStore,
} from "./music-files";

const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const bytesOf = (text: string) => new TextEncoder().encode(text);

async function* chunked(...parts: Uint8Array[]): AsyncGenerator<Uint8Array> {
  for (const part of parts) yield part;
}

async function collect(stream: AsyncIterable<Uint8Array> | undefined): Promise<string> {
  const parts: string[] = [];
  const decoder = new TextDecoder();
  for await (const chunk of stream ?? []) parts.push(decoder.decode(chunk, { stream: true }));
  return parts.join("");
}

const directories: string[] = [];
const temporaryDirectory = () => {
  const directory = mkdtempSync(join(tmpdir(), "music-files-"));
  directories.push(directory);
  return directory;
};
afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true });
});

const implementations: [string, () => Promise<MusicFileStore>][] = [
  ["in-memory", async () => createMemoryMusicFileStore()],
  ["filesystem", async () => openFsMusicFileStore(join(temporaryDirectory(), "music"))],
];

describe.each(implementations)("music file store (%s)", (_name, open) => {
  it("names a written file by the SHA-256 of its content across chunks", async () => {
    const store = await open();
    const stored = await store.write(chunked(bytesOf("hello "), bytesOf("world")));
    expect(stored).toEqual({ hash: sha256(bytesOf("hello world")), size: 11 });
    expect(await collect(await store.read(stored.hash))).toBe("hello world");
  });

  it("reads an inclusive byte range", async () => {
    const store = await open();
    const { hash } = await store.write(chunked(bytesOf("0123456789")));
    expect(await collect(await store.read(hash, { start: 2, end: 5 }))).toBe("2345");
  });

  it("stores the same content twice as one file", async () => {
    const store = await open();
    const first = await store.write(chunked(bytesOf("same")));
    const second = await store.write(chunked(bytesOf("sa"), bytesOf("me")));
    expect(second).toEqual(first);
    expect(await collect(await store.read(first.hash))).toBe("same");
  });

  it("reports existence and size, and forgets a deleted file", async () => {
    const store = await open();
    const { hash } = await store.write(chunked(bytesOf("abc")));
    expect(await store.exists(hash)).toBe(true);
    expect(await store.size(hash)).toBe(3);
    await store.delete(hash);
    expect(await store.exists(hash)).toBe(false);
    expect(await store.size(hash)).toBeUndefined();
    expect(await store.read(hash)).toBeUndefined();
  });

  it("deletes a missing file without error", async () => {
    const store = await open();
    await expect(store.delete(sha256(bytesOf("nothing")))).resolves.toBeUndefined();
  });

  it("refuses a name that is not a hash, so no path escapes the directory", async () => {
    const store = await open();
    await expect(store.read("../library.sqlite")).rejects.toBeInstanceOf(InvalidMusicHashError);
    await expect(store.exists("abc")).rejects.toBeInstanceOf(InvalidMusicHashError);
  });
});

describe("music hash", () => {
  it("accepts lower-case hex SHA-256 only", () => {
    expect(isMusicHash(sha256(bytesOf("x")))).toBe(true);
    expect(isMusicHash(sha256(bytesOf("x")).toUpperCase())).toBe(false);
    expect(isMusicHash("abc")).toBe(false);
  });
});

describe("filesystem music file store crash safety", () => {
  it("leaves no file under the hash when the process dies between write and rename", async () => {
    const directory = join(temporaryDirectory(), "music");
    const crashing = await openFsMusicFileStore(directory, {
      rename: () => Promise.reject(new Error("crash before rename")),
    });
    await expect(crashing.write(chunked(bytesOf("song")))).rejects.toThrow("crash before rename");
    expect(await crashing.exists(sha256(bytesOf("song")))).toBe(false);
    expect(await readdir(directory)).toEqual([]);
  });

  it("removes the temporary file of a write that failed mid-stream", async () => {
    const directory = join(temporaryDirectory(), "music");
    const store = await openFsMusicFileStore(directory);
    async function* broken(): AsyncGenerator<Uint8Array> {
      yield bytesOf("part");
      throw new Error("connection lost");
    }
    await expect(store.write(broken())).rejects.toThrow("connection lost");
    expect(await readdir(directory)).toEqual([]);
  });

  it("rejects the write, without a process error, when the temporary file cannot be opened", async () => {
    const directory = join(temporaryDirectory(), "music");
    const store = await openFsMusicFileStore(directory);
    rmSync(directory, { recursive: true });
    await expect(store.write(chunked(bytesOf("song")))).rejects.toThrow("ENOENT");
  });

  it("sweeps temporary files a killed process left and keeps finished files", async () => {
    const directory = join(temporaryDirectory(), "music");
    const first = await openFsMusicFileStore(directory);
    const { hash } = await first.write(chunked(bytesOf("kept")));
    writeFileSync(join(directory, "upload-dead.tmp"), "half");
    const reopened = await openFsMusicFileStore(directory);
    expect(await readdir(directory)).toEqual([hash]);
    expect(await collect(await reopened.read(hash))).toBe("kept");
  });

  it("syncs the file before the rename and the folder after it", async () => {
    const directory = join(temporaryDirectory(), "music");
    const steps: string[][] = [];
    const store = await openFsMusicFileStore(directory, {
      sync: async (path) => {
        steps.push(["sync", basename(path)]);
      },
      rename: async (from, to) => {
        steps.push(["rename", basename(from), basename(to)]);
        await rename(from, to);
      },
    });
    const { hash } = await store.write(chunked(bytesOf("song")));
    const temporary = steps[0]?.[1] ?? "";
    expect(temporary).toMatch(/^upload-.*\.tmp$/);
    expect(steps).toEqual([
      ["sync", temporary],
      ["rename", temporary, hash],
      ["sync", "music"],
    ]);
  });

  it("writes again after a crashed attempt", async () => {
    const directory = join(temporaryDirectory(), "music");
    let crash = true;
    const store = await openFsMusicFileStore(directory, {
      rename: async (from, to) => {
        if (crash) throw new Error("crash");
        await rename(from, to);
      },
    });
    await expect(store.write(chunked(bytesOf("song")))).rejects.toThrow("crash");
    crash = false;
    const stored = await store.write(chunked(bytesOf("song")));
    expect(await collect(await store.read(stored.hash))).toBe("song");
  });
});
