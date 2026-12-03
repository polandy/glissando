import { randomUUID } from "node:crypto";
import { createReadStream, createWriteStream, type WriteStream } from "node:fs";
import { mkdir, readdir, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import {
  assertMusicHash,
  createContentFingerprint,
  type MusicFileStore,
  type StoredMusicFile,
} from "./music-files";

/** Music files on disk: written to a temporary name, hashed on the way, renamed to the hash. */

const TEMP_PREFIX = "upload-";
const TEMP_SUFFIX = ".tmp";
const NOT_FOUND = "ENOENT";

export interface FsMusicFileOperations {
  readonly rename: (from: string, to: string) => Promise<void>;
}

const realOperations: FsMusicFileOperations = { rename };

function isMissing(error: unknown): boolean {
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

async function streamToFile(chunks: AsyncIterable<Uint8Array>, path: string) {
  const fingerprint = createContentFingerprint();
  const target = createWriteStream(path, { flags: "wx" });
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
  operations: FsMusicFileOperations = realOperations,
): Promise<MusicFileStore> {
  await mkdir(directory, { recursive: true });
  for (const name of await readdir(directory)) {
    if (name.startsWith(TEMP_PREFIX) && name.endsWith(TEMP_SUFFIX)) {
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
        await operations.rename(temporary, pathOf(stored.hash));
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
