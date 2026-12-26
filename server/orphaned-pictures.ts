import { rmSync } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { isMissing } from "./music-files";
import { isPictureFileName, isSlideshowFolderName } from "./picture-files";

interface OrphanSearch {
  /** The folder of all slideshows' picture folders. */
  readonly directory: string;
  /** Only files last written before this time, in ms, are deleted. */
  readonly writtenBefore: number;
  /** Whether a picture row names the file. */
  readonly isNamed: (slideshowId: string, fileName: string) => boolean;
  readonly logError: (line: string) => void;
}

/** Deletes old files the picture store wrote and no row names; answers how many. */
export async function deleteOrphanedPictures(search: OrphanSearch): Promise<number> {
  let deleted = 0;
  for (const slideshowId of (await readdir(search.directory)).filter(isSlideshowFolderName)) {
    try {
      const names = await namesIn(join(search.directory, slideshowId));
      for (const name of names.filter(isPictureFileName)) {
        if (await deleteIfOrphaned(search, slideshowId, name)) deleted += 1;
      }
    } catch (error) {
      search.logError(`clean-up: picture folder ${slideshowId} not cleaned up: ${String(error)}`);
    }
  }
  return deleted;
}

async function deleteIfOrphaned(
  { directory, writtenBefore, isNamed }: OrphanSearch,
  slideshowId: string,
  name: string,
): Promise<boolean> {
  const path = join(directory, slideshowId, name);
  const file = await statOf(path);
  if (file === undefined || file.isDirectory() || file.mtimeMs >= writtenBefore) return false;
  // Synchronous from here on, so no upload can give the file its row in between.
  if (isNamed(slideshowId, name)) return false;
  rmSync(path, { force: true });
  return true;
}

/** Undefined for what a request has deleted since it was listed. */
async function statOf(path: string) {
  try {
    return await stat(path);
  } catch (error) {
    if (isMissing(error)) return undefined;
    throw error;
  }
}

/** Empty for what is no folder, or is gone since it was listed. */
async function namesIn(folder: string): Promise<string[]> {
  try {
    return (await stat(folder)).isDirectory() ? await readdir(folder) : [];
  } catch (error) {
    if (isMissing(error)) return [];
    throw error;
  }
}
