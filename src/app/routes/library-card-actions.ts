import type { CutOffImports } from "../import/cut-off-imports";
import type { RunningImports } from "../import/running-imports";
import type { SetAsideHandover } from "../import/set-aside-handover";
import type { ChosenSongMarks } from "../sample-music/chosen-song-marks";
import type { LibraryStore } from "../../library/library-store";
import { SlideshowNotFoundError } from "../../library/library-store";
import { copyOfSlideshow } from "../../library/slideshow-copy";
import { renameSlideshow } from "../../library/slideshow-edits";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import type { Route } from "../navigation/route";
import type { Toaster } from "../toast/toaster";
import { inBackground } from "../errors/background";

export interface LibraryCardActionsPorts {
  readonly store: Pick<
    LibraryStore,
    "getSlideshow" | "saveSlideshow" | "updateSlideshowWith" | "deleteSlideshow"
  >;
  readonly toaster: Pick<Toaster, "show">;
  readonly chosenSongMarks: Pick<ChosenSongMarks, "remove">;
  readonly setAside: Pick<SetAsideHandover, "forget">;
  readonly runningImports: Pick<RunningImports, "forget">;
  readonly cutOffImports: Pick<CutOffImports, "forget">;
  /** Turns off a deleted slideshow's link and deletes its copy on the server. */
  readonly deviceLinks: { forget(slideshowId: string): Promise<void> };
  readonly newId: () => string;
  readonly now: () => Date;
  readonly automaticTitle: (slideshow: StoredSlideshow) => string;
  readonly copyTitle: (title: string) => string;
  readonly duplicatedText: (title: string) => string;
  readonly deletedText: () => string;
  readonly undoLabel: () => string;
  /** The screen that shows the cards: leaving it ends the delete's undo toast. */
  readonly startRoute: Route;
  /** The stored slideshows changed: the screen reloads its cards. */
  readonly onChanged: () => void;
  readonly onError: (error: unknown) => void;
}

/** What the library's card menu does to a device slideshow. */
export class LibraryCardActions {
  readonly #ports: LibraryCardActionsPorts;
  readonly #pending = new Set<Promise<void>>();

  constructor(ports: LibraryCardActionsPorts) {
    this.#ports = ports;
  }

  /** An empty title means the automatic one. */
  async rename(slideshowId: string, typed: string): Promise<void> {
    const { store, automaticTitle } = this.#ports;
    await store.updateSlideshowWith(slideshowId, (current) =>
      renameSlideshow(current, typed, automaticTitle(current)),
    );
    this.#ports.onChanged();
  }

  async duplicate(slideshowId: string): Promise<void> {
    const ports = this.#ports;
    const source = await ports.store.getSlideshow(slideshowId);
    const copy = copyOfSlideshow(source, {
      id: ports.newId(),
      title: ports.copyTitle(source.title),
      createdAt: ports.now().toISOString(),
    });
    await ports.store.saveSlideshow(copy);
    ports.onChanged();
    ports.toaster.show({ text: ports.duplicatedText(copy.title), tone: "info" });
  }

  /** The card goes at once; the slideshow is deleted when its undo toast closes without Undo. */
  remove(
    slideshowId: string,
    card: { hide: (id: string) => void; restore: (id: string) => void },
  ): void {
    const ports = this.#ports;
    card.hide(slideshowId);
    ports.toaster.show({
      text: ports.deletedText(),
      tone: "info",
      route: ports.startRoute,
      action: { label: ports.undoLabel(), run: () => card.restore(slideshowId) },
      onClosed: () => this.#track(this.#delete(slideshowId)),
    });
  }

  /** Resolves once every deletion started so far has ended. */
  async settled(): Promise<void> {
    await Promise.all(this.#pending);
  }

  async #delete(slideshowId: string): Promise<void> {
    try {
      await this.#ports.store.deleteSlideshow(slideshowId);
    } catch (error) {
      if (!(error instanceof SlideshowNotFoundError)) {
        this.#ports.onError(error);
        return;
      }
    }
    this.#ports.chosenSongMarks.remove(slideshowId);
    this.#ports.cutOffImports.forget(slideshowId);
    await this.#ports.runningImports.forget(slideshowId);
    await this.#ports.setAside.forget(slideshowId);
    await this.#ports.deviceLinks.forget(slideshowId);
  }

  #track(work: Promise<void>): void {
    this.#pending.add(work);
    inBackground(work.finally(() => this.#pending.delete(work)));
  }
}
