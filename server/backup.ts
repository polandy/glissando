import { copyFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { MUSIC_DIRECTORY, PICTURES_DIRECTORY } from "./config";
import { isMissing, isUploadUnderWay } from "./music-files";

const FILES_SUFFIX = ".files" as const;

/**
 * Copies the live library: the database into the new file `target`, then its music and pictures
 * into the new folder `<target>.files`; fails when either exists.
 */
export function backupLibrary(database: DatabaseSync, dataDir: string, target: string): void {
  const files = `${target}${FILES_SUFFIX}`;
  if (existsSync(files)) {
    throw new Error(`${files} already exists; name a new backup file or move that folder away`);
  }
  // The database first: a file its rows name is on disk by then, unless deleted since.
  database.prepare("VACUUM INTO ?").run(target);
  mkdirSync(files);
  for (const folder of [PICTURES_DIRECTORY, MUSIC_DIRECTORY]) {
    copyFolder(join(dataDir, folder), join(files, folder));
  }
}

/** Skips uploads under way and what the running service deletes meanwhile. */
function copyFolder(from: string, to: string): void {
  mkdirSync(to);
  for (const entry of entriesOf(from)) {
    const source = join(from, entry.name);
    if (entry.isDirectory()) copyFolder(source, join(to, entry.name));
    else if (!isUploadUnderWay(entry.name)) copyUnlessGone(source, join(to, entry.name));
  }
}

function entriesOf(folder: string) {
  try {
    return readdirSync(folder, { withFileTypes: true });
  } catch (error) {
    if (isMissing(error)) return [];
    throw error;
  }
}

function copyUnlessGone(source: string, target: string): void {
  try {
    copyFileSync(source, target);
  } catch (error) {
    if (!isMissing(error)) throw error;
  }
}
