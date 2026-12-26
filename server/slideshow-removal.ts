import type { ServerDocument } from "../src/server-library/server-document";
import type { LibraryRepository, SlideshowRecord } from "./library-repository";
import type { PictureFileStore } from "./picture-files";

export interface RemovalDependencies {
  readonly repository: LibraryRepository;
  readonly pictureFiles: PictureFileStore;
  /** Milliseconds since the epoch. */
  readonly now: () => number;
  readonly log: (line: string) => void;
}

/** Deleting a slideshow, and releasing what its document alone named. */
export function slideshowRemoval({ repository, pictureFiles, now, log }: RemovalDependencies) {
  /** Restarts grace of music no slideshow names; the sweep deletes it later, so undo finds it. */
  const releaseUnreferencedMusic = (before: ServerDocument, after?: ServerDocument): void => {
    const afterIds = new Set(after?.slideshow.songs.map((song) => song.musicId) ?? []);
    for (const { musicId } of before.slideshow.songs) {
      if (!afterIds.has(musicId) && !repository.isMusicReferenced(musicId)) {
        repository.restartMusicGrace(musicId, now());
      }
    }
  };

  /** Deletes the focus of pictures no slideshow names any more (ADR-0041); no grace period. */
  const releaseUnreferencedPictureFocus = (
    before: ServerDocument,
    after?: ServerDocument,
  ): void => {
    const afterIds = new Set(
      after?.slideshow.pictures.map((picture) => picture.immichAssetId) ?? [],
    );
    for (const { immichAssetId } of before.slideshow.pictures) {
      if (immichAssetId === undefined) continue;
      if (!afterIds.has(immichAssetId) && !repository.isPictureReferenced(immichAssetId)) {
        repository.deletePictureFocus(immichAssetId);
      }
    }
  };

  /** Releases what `before` named and `after` does not; after the write, in its transaction. */
  const releaseUnreferenced = (before: ServerDocument, after?: ServerDocument): void => {
    releaseUnreferencedMusic(before, after);
    releaseUnreferencedPictureFocus(before, after);
  };

  return {
    releaseUnreferenced,

    /** Inside a transaction; `deletePictureFiles` follows once it is committed. */
    deleteRows({ id, document }: SlideshowRecord): void {
      repository.deleteSlideshow(id);
      releaseUnreferenced(document);
    },

    /** The rows are gone already; a file left behind is logged, never the deletion's failure. */
    async deletePictureFiles(id: string): Promise<void> {
      try {
        await pictureFiles.deleteSlideshow(id);
      } catch (error) {
        log(`picture files of slideshow ${id} not deleted: ${String(error)}`);
      }
    },
  };
}
