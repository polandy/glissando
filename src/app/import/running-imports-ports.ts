import type { FocusPass } from "../../library/focus-pass";
import type { LibraryStore } from "../../library/library-store";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import type { Toaster } from "../toast/toaster";
import type { SetAsideHandover } from "./set-aside-handover";
import type { SkippedFilesHandover } from "./skipped-files-handover";

/** What `RunningImports` needs from the app. */
export interface RunningImportsPorts {
  readonly store: Pick<LibraryStore, "getSlideshow" | "updateSlideshowWith">;
  readonly setAside: Pick<SetAsideHandover, "keep">;
  readonly skippedFiles: Pick<SkippedFilesHandover, "keep">;
  /** The title from the capture dates, distinct from the other slideshows' titles. */
  automaticTitle(slideshow: StoredSlideshow): Promise<string>;
  readonly toaster: Pick<Toaster, "show">;
  /** The toast's text once the slideshow has all its `count` pictures. */
  readyText(count: number): string;
  readonly focusPass: Pick<FocusPass, "start">;
  /** Deletes media no slideshow uses and no claim in any tab spares; reports failures. */
  deleteAbandonedMedia(): void;
  reportError(error: unknown): void;
}
