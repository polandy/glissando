import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, readdir, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import {
  createContentFingerprint,
  type FsMusicFileOperations,
  isMissing,
  isMusicHash,
  isUploadUnderWay,
  realFileOperations,
  streamToFile,
  TEMP_PREFIX,
  TEMP_SUFFIX,
} from "./music-files";

/** A slideshow's picture copies, in files named by the SHA-256 of their bytes (ADR-0070). */

/** Received bytes, waiting to be kept under their hash or thrown away. */
export interface ReceivedPicture {
  readonly hash: string;
  readonly size: number;
  keep(): Promise<void>;
  discard(): Promise<void>;
}

export interface PictureFileStore {
  /** Holds the bytes apart from the kept pictures until `keep`. */
  receive(slideshowId: string, chunks: AsyncIterable<Uint8Array>): Promise<ReceivedPicture>;
  read(slideshowId: string, hash: string): Promise<AsyncIterable<Uint8Array> | undefined>;
  size(slideshowId: string, hash: string): Promise<number | undefined>;
  /** Deletes every picture of the slideshow. */
  deleteSlideshow(slideshowId: string): Promise<void>;
}

/** Server-made slideshow ids are UUIDs; this refuses anything that could name another folder. */
const SLIDESHOW_ID_PATTERN = /^[0-9A-Za-z_-]+$/;

export const isSlideshowFolderName = (name: string): boolean => SLIDESHOW_ID_PATTERN.test(name);

/** Whether the store gives its files such a name: a kept picture or an upload under way. */
export const isPictureFileName = (name: string): boolean =>
  isMusicHash(name) || isUploadUnderWay(name);

export class InvalidPictureNameError extends Error {
  constructor(name: string) {
    super(
      `not a slideshow id or SHA-256 hex digest a picture file may use: ${JSON.stringify(name)}`,
    );
  }
}

function assertNames(slideshowId: string, hash?: string): void {
  if (!isSlideshowFolderName(slideshowId)) throw new InvalidPictureNameError(slideshowId);
  if (hash !== undefined && !isMusicHash(hash)) throw new InvalidPictureNameError(hash);
}

async function* oneChunk(bytes: Uint8Array): AsyncGenerator<Uint8Array> {
  yield bytes;
}

export function createMemoryPictureFileStore(): PictureFileStore {
  const slideshows = new Map<string, Map<string, Uint8Array>>();
  const find = (slideshowId: string, hash: string) => {
    assertNames(slideshowId, hash);
    return slideshows.get(slideshowId)?.get(hash);
  };
  return {
    async receive(slideshowId, chunks) {
      assertNames(slideshowId);
      const fingerprint = createContentFingerprint();
      const parts: Uint8Array[] = [];
      for await (const chunk of chunks) {
        fingerprint.add(chunk);
        parts.push(chunk);
      }
      const { hash, size } = fingerprint.finish();
      const bytes = new Uint8Array(size);
      let offset = 0;
      for (const part of parts) {
        bytes.set(part, offset);
        offset += part.byteLength;
      }
      return {
        hash,
        size,
        async keep() {
          const pictures = slideshows.get(slideshowId) ?? new Map<string, Uint8Array>();
          slideshows.set(slideshowId, pictures.set(hash, bytes));
        },
        discard: async () => undefined,
      };
    },
    async read(slideshowId, hash) {
      const bytes = find(slideshowId, hash);
      return bytes === undefined ? undefined : oneChunk(bytes);
    },
    size: async (slideshowId, hash) => find(slideshowId, hash)?.byteLength,
    async deleteSlideshow(slideshowId) {
      assertNames(slideshowId);
      slideshows.delete(slideshowId);
    },
  };
}

/** Each slideshow's folder also holds its uploads under way, so a rename never crosses folders. */
export async function openFsPictureFileStore(
  directory: string,
  replaced: Partial<FsMusicFileOperations> = {},
): Promise<PictureFileStore> {
  const operations = { ...realFileOperations, ...replaced };
  await mkdir(directory, { recursive: true });
  for (const entry of await readdir(directory)) {
    const folder = join(directory, entry);
    if (!(await stat(folder)).isDirectory()) continue;
    for (const name of await readdir(folder)) {
      if (isUploadUnderWay(name)) {
        await rm(join(folder, name), { force: true });
      }
    }
  }
  const folderOf = (slideshowId: string) => {
    assertNames(slideshowId);
    return join(directory, slideshowId);
  };
  const pathOf = (slideshowId: string, hash: string) => {
    assertNames(slideshowId, hash);
    return join(directory, slideshowId, hash);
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
    async receive(slideshowId, chunks) {
      const folder = folderOf(slideshowId);
      if ((await mkdir(folder, { recursive: true })) !== undefined) {
        await operations.sync(directory);
      }
      const temporary = join(folder, `${TEMP_PREFIX}${randomUUID()}${TEMP_SUFFIX}`);
      let stored;
      try {
        stored = await streamToFile(chunks, temporary);
        await operations.sync(temporary);
      } catch (error) {
        await rm(temporary, { force: true });
        throw error;
      }
      const { hash, size } = stored;
      return {
        hash,
        size,
        async keep() {
          await operations.rename(temporary, pathOf(slideshowId, hash));
          await operations.sync(folder);
        },
        discard: () => rm(temporary, { force: true }),
      };
    },
    async read(slideshowId, hash) {
      const path = pathOf(slideshowId, hash);
      return (await sizeOf(path)) === undefined ? undefined : createReadStream(path, {});
    },
    size: async (slideshowId, hash) => sizeOf(pathOf(slideshowId, hash)),
    deleteSlideshow: async (slideshowId) =>
      rm(folderOf(slideshowId), { recursive: true, force: true }),
  };
}
