import { createHash, randomUUID } from "node:crypto";
import { createReadStream, createWriteStream, type WriteStream } from "node:fs";
import { mkdir, open, readdir, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";

/** Music bytes in files named by the hex SHA-256 of their content (ADR-0065). */

/** Inclusive byte range, like an HTTP `Range` after validation. */
export interface ByteRange {
  readonly start: number;
  readonly end: number;
}

export interface StoredMusicFile {
  readonly hash: string;
  readonly size: number;
}

export interface MusicFileStore {
  /** Atomic and idempotent: the same content twice is one file. */
  write(chunks: AsyncIterable<Uint8Array>): Promise<StoredMusicFile>;
  /** The whole file or a range of it; undefined when there is no such file. */
  read(hash: string, range?: ByteRange): Promise<AsyncIterable<Uint8Array> | undefined>;
  delete(hash: string): Promise<void>;
  exists(hash: string): Promise<boolean>;
  size(hash: string): Promise<number | undefined>;
}

const HASH_PATTERN = /^[0-9a-f]{64}$/;

export function isMusicHash(value: string): boolean {
  return HASH_PATTERN.test(value);
}

export class InvalidMusicHashError extends Error {
  constructor(hash: string) {
    super(`not a SHA-256 hex digest: ${hash}`);
  }
}

function assertMusicHash(hash: string): void {
  if (!isMusicHash(hash)) throw new InvalidMusicHashError(hash);
}

/** Running digest and length of a stream, kept apart from where the bytes go. */
export function createContentFingerprint() {
  const hash = createHash("sha256");
  let size = 0;
  return {
    add(chunk: Uint8Array): void {
      hash.update(chunk);
      size += chunk.byteLength;
    },
    finish: (): StoredMusicFile => ({ hash: hash.digest("hex"), size }),
  };
}

async function* oneChunk(bytes: Uint8Array): AsyncGenerator<Uint8Array> {
  yield bytes;
}

/** Whole bytes for a range, shared by the in-memory store. */
function slice(bytes: Uint8Array, range: ByteRange | undefined): Uint8Array {
  return range === undefined ? bytes : bytes.subarray(range.start, range.end + 1);
}

/** A store in memory; `putSync` seeds a file without awaiting, for test setup. */
export interface MemoryMusicFileStore extends MusicFileStore {
  putSync(bytes: Uint8Array): StoredMusicFile;
}

export function createMemoryMusicFileStore(): MemoryMusicFileStore {
  const files = new Map<string, Uint8Array>();
  return {
    putSync(bytes) {
      const fingerprint = createContentFingerprint();
      fingerprint.add(bytes);
      const stored = fingerprint.finish();
      files.set(stored.hash, bytes);
      return stored;
    },
    async write(chunks) {
      const fingerprint = createContentFingerprint();
      const kept: Uint8Array[] = [];
      for await (const chunk of chunks) {
        fingerprint.add(chunk);
        kept.push(chunk);
      }
      const stored = fingerprint.finish();
      const bytes = new Uint8Array(stored.size);
      let offset = 0;
      for (const chunk of kept) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
      files.set(stored.hash, bytes);
      return stored;
    },
    async read(hash, range) {
      assertMusicHash(hash);
      const bytes = files.get(hash);
      return bytes === undefined ? undefined : oneChunk(slice(bytes, range));
    },
    async delete(hash) {
      assertMusicHash(hash);
      files.delete(hash);
    },
    async exists(hash) {
      assertMusicHash(hash);
      return files.has(hash);
    },
    async size(hash) {
      assertMusicHash(hash);
      return files.get(hash)?.byteLength;
    },
  };
}

/** Music files on disk: written to a temporary name, hashed on the way, renamed to the hash. */

/** The name of an upload under way, `upload-<uuid>.tmp`, beside the files it becomes one of. */
export const TEMP_PREFIX = "upload-";
export const TEMP_SUFFIX = ".tmp";

export const isUploadUnderWay = (name: string): boolean =>
  name.startsWith(TEMP_PREFIX) && name.endsWith(TEMP_SUFFIX);
const NOT_FOUND = "ENOENT";

export interface FsMusicFileOperations {
  readonly rename: (from: string, to: string) => Promise<void>;
  /** Flushes a file's bytes, or a folder's entries, to the disk. */
  readonly sync: (path: string) => Promise<void>;
}

async function syncPath(path: string): Promise<void> {
  const handle = await open(path, "r");
  try {
    await handle.sync();
  } finally {
    await handle.close();
  }
}

export const realFileOperations: FsMusicFileOperations = { rename, sync: syncPath };

export function isMissing(error: unknown): boolean {
  return error instanceof Error && (error as { code?: string }).code === NOT_FOUND;
}

function writeChunk(target: WriteStream, chunk: Uint8Array): Promise<void> {
  return new Promise((resolve, reject) =>
    target.write(chunk, (error) => (error ? reject(error) : resolve())),
  );
}

function finish(target: WriteStream): Promise<void> {
  return new Promise((resolve, reject) =>
    target.end((error) => (error ? reject(error) : resolve())),
  );
}

/** Writes the chunks to a new file at `path`, answering their hash and size. */
export async function streamToFile(chunks: AsyncIterable<Uint8Array>, path: string) {
  const fingerprint = createContentFingerprint();
  const target = createWriteStream(path, { flags: "wx" });
  // A stream failure also reaches the write callbacks; without a listener it would be uncaught.
  target.on("error", () => undefined);
  try {
    for await (const chunk of chunks) {
      fingerprint.add(chunk);
      await writeChunk(target, chunk);
    }
    await finish(target);
  } catch (error) {
    target.destroy();
    throw error;
  }
  return fingerprint.finish();
}

/** Creates the directory and removes temporary files a crash left behind. */
export async function openFsMusicFileStore(
  directory: string,
  replaced: Partial<FsMusicFileOperations> = {},
): Promise<MusicFileStore> {
  const operations = { ...realFileOperations, ...replaced };
  await mkdir(directory, { recursive: true });
  for (const name of await readdir(directory)) {
    if (isUploadUnderWay(name)) {
      await rm(join(directory, name), { force: true });
    }
  }
  const pathOf = (hash: string) => {
    assertMusicHash(hash);
    return join(directory, hash);
  };
  const sizeOf = async (path: string) => {
    try {
      return (await stat(path)).size;
    } catch (error) {
      if (isMissing(error)) return undefined;
      throw error;
    }
  };
  return {
    async write(chunks): Promise<StoredMusicFile> {
      const temporary = join(directory, `${TEMP_PREFIX}${randomUUID()}${TEMP_SUFFIX}`);
      try {
        const stored = await streamToFile(chunks, temporary);
        await operations.sync(temporary);
        await operations.rename(temporary, pathOf(stored.hash));
        await operations.sync(directory);
        return stored;
      } catch (error) {
        await rm(temporary, { force: true });
        throw error;
      }
    },
    async read(hash, range) {
      const path = pathOf(hash);
      if ((await sizeOf(path)) === undefined) return undefined;
      return createReadStream(path, range ?? {});
    },
    delete: (hash) => rm(pathOf(hash), { force: true }),
    exists: async (hash) => (await sizeOf(pathOf(hash))) !== undefined,
    size: (hash) => sizeOf(pathOf(hash)),
  };
}
