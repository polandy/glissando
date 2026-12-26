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
}

/** Deletes old files the picture store wrote and no row names; answers how many. */
export async function deleteOrphanedPictures({
  directory,
  writtenBefore,
  isNamed,
}: OrphanSearch): Promise<number> {
  let deleted = 0;
  for (const slideshowId of (await readdir(directory)).filter(isSlideshowFolderName)) {
    const folder = join(directory, slideshowId);
    if ((await statOf(folder))?.isDirectory() !== true) continue;
    for (const name of (await namesIn(folder)).filter(isPictureFileName)) {
      const path = join(folder, name);
      const file = await statOf(path);
      if (file === undefined || file.isDirectory() || file.mtimeMs >= writtenBefore) continue;
      // Synchronous from here on, so no upload can give the file its row in between.
      if (isNamed(slideshowId, name)) continue;
      rmSync(path, { force: true });
      deleted += 1;
    }
  }
  return deleted;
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

async function namesIn(folder: string): Promise<string[]> {
  try {
    return await readdir(folder);
  } catch (error) {
    if (isMissing(error)) return [];
    throw error;
  }
}
