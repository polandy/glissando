import type { LibraryHandlerDependencies } from "./library-handler";
import { deleteOrphanedPictures } from "./orphaned-pictures";
import { slideshowRemoval } from "./slideshow-removal";
import type { Repeat } from "./tv/event-stream";

const DAY_MS = 24 * 60 * 60 * 1000;
/** A younger copy or file may still be uploading. */
const UPLOAD_GRACE_MS = DAY_MS;
/** How long an expired link can still be given a new end. */
const EXPIRED_LINK_GRACE_MS = 30 * DAY_MS;

interface CleanupDependencies extends Pick<
  LibraryHandlerDependencies,
  "repository" | "pictureFiles" | "now" | "log"
> {
  /** The folder `pictureFiles` keeps its files in. */
  readonly picturesDirectory: string;
  readonly repeatEvery: Repeat;
  readonly logError: (line: string) => void;
}

/** Deletes outdated link copies and orphaned picture files now and then once a day (ADR-0070). */
export function startLinkCopyCleanup(dependencies: CleanupDependencies): void {
  const { repeatEvery, logError } = dependencies;
  const run = () => {
    cleanUp(dependencies).catch((error: unknown) => logError(`clean-up failed: ${String(error)}`));
  };
  run();
  repeatEvery(DAY_MS, run);
}

async function cleanUp(dependencies: CleanupDependencies): Promise<void> {
  const { repository, picturesDirectory, now, log } = dependencies;
  const startedAt = now();
  const copies = await deleteOutdatedCopies(dependencies, startedAt);
  const files = await deleteOrphanedPictures({
    directory: picturesDirectory,
    writtenBefore: startedAt - UPLOAD_GRACE_MS,
    isNamed: (slideshowId, name) => repository.findPicture(slideshowId, name) !== undefined,
  });
  log(`clean-up deleted: link copies ${copies}, orphaned picture files ${files}`);
}

/** All rows go before the first file, without a pause in which a request could revive a link. */
async function deleteOutdatedCopies(
  dependencies: CleanupDependencies,
  startedAt: number,
): Promise<number> {
  const { repository, logError } = dependencies;
  const removal = slideshowRemoval(dependencies);
  const outdated = repository.outdatedLinkCopies({
    createdBefore: startedAt - UPLOAD_GRACE_MS,
    expiredBefore: startedAt - EXPIRED_LINK_GRACE_MS,
  });
  const deleted = outdated.filter((id) => {
    try {
      return repository.inTransaction(() => {
        const copy = repository.findSlideshow(id);
        if (copy === undefined) return false;
        removal.deleteRows(copy);
        return true;
      });
    } catch (error) {
      logError(`clean-up: link copy ${id} not deleted: ${String(error)}`);
      return false;
    }
  });
  for (const id of deleted) await removal.deletePictureFiles(id);
  return deleted.length;
}
