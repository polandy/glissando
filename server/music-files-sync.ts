import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { StoredMusicFile } from "./music-files";

const TEMP_PREFIX = "upload-";
const TEMP_SUFFIX = ".tmp";

/** Writes `bytes` to the hash-named file in `directory`, same layout as the file store; idempotent. */
export function writeMusicFileSync(directory: string, bytes: Uint8Array): StoredMusicFile {
  mkdirSync(directory, { recursive: true });
  const stored = { hash: createHash("sha256").update(bytes).digest("hex"), size: bytes.byteLength };
  const target = join(directory, stored.hash);
  if (existsSync(target) && statSync(target).size === stored.size) return stored;
  const temporary = join(directory, `${TEMP_PREFIX}${randomUUID()}${TEMP_SUFFIX}`);
  try {
    writeFileSync(temporary, bytes, { flag: "wx" });
    renameSync(temporary, target);
  } catch (error) {
    rmSync(temporary, { force: true });
    throw error;
  }
  return stored;
}
