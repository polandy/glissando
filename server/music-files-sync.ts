import { createHash, randomUUID } from "node:crypto";
import {
  closeSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import type { StoredMusicFile } from "./music-files";

const TEMP_PREFIX = "upload-";
const TEMP_SUFFIX = ".tmp";

export interface SyncFileOperations {
  readonly rename: (from: string, to: string) => void;
  /** Flushes a file's bytes, or a folder's entries, to the disk. */
  readonly sync: (path: string) => void;
}

function syncPath(path: string): void {
  const descriptor = openSync(path, "r");
  try {
    fsyncSync(descriptor);
  } finally {
    closeSync(descriptor);
  }
}

const realOperations: SyncFileOperations = { rename: renameSync, sync: syncPath };

/** Writes `bytes` to the hash-named file in `directory`, same layout as the file store; idempotent. */
export function writeMusicFileSync(
  directory: string,
  bytes: Uint8Array,
  replaced: Partial<SyncFileOperations> = {},
): StoredMusicFile {
  const operations = { ...realOperations, ...replaced };
  mkdirSync(directory, { recursive: true });
  const stored = { hash: createHash("sha256").update(bytes).digest("hex"), size: bytes.byteLength };
  const target = join(directory, stored.hash);
  if (existsSync(target) && statSync(target).size === stored.size) return stored;
  const temporary = join(directory, `${TEMP_PREFIX}${randomUUID()}${TEMP_SUFFIX}`);
  try {
    writeFileSync(temporary, bytes, { flag: "wx" });
    operations.sync(temporary);
    operations.rename(temporary, target);
    operations.sync(directory);
  } catch (error) {
    rmSync(temporary, { force: true });
    throw error;
  }
  return stored;
}
