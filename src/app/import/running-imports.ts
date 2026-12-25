import type { FocusPass } from "../../library/focus-pass";
import { SlideshowNotFoundError, type LibraryStore } from "../../library/library-store";
import { AT_END } from "../../library/added-placement";
import { addPictures } from "../../library/slideshow-edits";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import type { Toaster } from "../toast/toaster";
import type { PictureIntake } from "./picture-intake";
import { RunningImport, type ImportProgress, type SlideshowEdit } from "./running-import";
import { finishImport } from "./running-import-end";
import type { SetAsideHandover } from "./set-aside-handover";
import type { SkippedFilesHandover } from "./skipped-files-handover";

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

export interface RunningImportState {
  /** Null once every picture is in, or the import was stopped. */
  readonly progress: ImportProgress | null;
  /** How many pictures were in when the storage was full, until dismissed; null otherwise. */
  readonly storageFull: number | null;
}

const NOTHING: RunningImportState = { progress: null, storageFull: null };

/** The imports that go on behind their slideshows, across screens (ADR-0069); none rejects. */
export class RunningImports {
  readonly #ports: RunningImportsPorts;
  readonly #runs = new Map<string, RunningImport>();
  readonly #storageFull = new Map<string, number>();
  readonly #listeners = new Set<() => void>();
  readonly #followers = new Map<string, Set<(edit: SlideshowEdit) => void>>();

  constructor(ports: RunningImportsPorts) {
    this.#ports = ports;
  }

  /** An import has not ended yet. */
  get busy(): boolean {
    return this.#runs.size > 0;
  }

  stateOf(slideshowId: string): RunningImportState {
    const progress = this.#runs.get(slideshowId)?.progress ?? null;
    const storageFull = this.#storageFull.get(slideshowId) ?? null;
    return progress === null && storageFull === null ? NOTHING : { progress, storageFull };
  }

  /** Called at once and with every change; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    listener();
    return () => this.#listeners.delete(listener);
  }

  /** Tells every edit the import makes to the stored slideshow; returns the unsubscribe function. */
  follow(slideshowId: string, listener: (edit: SlideshowEdit) => void): () => void {
    const followers = this.#followers.get(slideshowId) ?? new Set();
    this.#followers.set(slideshowId, followers.add(listener));
    return () => {
      followers.delete(listener);
      if (followers.size === 0) this.#followers.delete(slideshowId);
    };
  }

  /** Adds what the intake still takes in to the created slideshow; resolves once that has ended. */
  async start(created: StoredSlideshow, intake: PictureIntake): Promise<void> {
    const run: RunningImport = new RunningImport(created, intake, {
      joined: (pictures) =>
        this.#edit(run, (slideshow) => addPictures(slideshow, pictures, AT_END)),
      changed: () => this.#publish(),
    });
    this.#runs.set(created.id, run);
    run.follow();
    try {
      const failure = await run.settled();
      if (run.gone) return;
      const storageFull = await finishImport(run, this.#ports, (edit) => this.#edit(run, edit));
      if (run.gone) return;
      if (storageFull !== null) this.#storageFull.set(created.id, storageFull);
      if (failure !== null) this.#ports.reportError(failure);
    } catch (error) {
      if (!run.gone) this.#ports.reportError(error);
    } finally {
      run.end();
      if (this.#runs.get(created.id) === run) this.#runs.delete(created.id);
      this.#publish();
    }
  }

  /** The user moved or edited these pictures: the import never sets them aside. */
  touched(slideshowId: string, pictureIds: readonly string[]): void {
    this.#runs.get(slideshowId)?.touch(pictureIds);
  }

  /** Ends the import; what is in stays, and the check and the title still follow. */
  stop(slideshowId: string): void {
    this.#runs.get(slideshowId)?.stop();
  }

  dismissStorageFull(slideshowId: string): void {
    if (this.#storageFull.delete(slideshowId)) this.#publish();
  }

  /** The slideshow is deleted: its import ends and leaves nothing behind. */
  async forget(slideshowId: string): Promise<void> {
    this.dismissStorageFull(slideshowId);
    const run = this.#runs.get(slideshowId);
    if (run !== undefined) await this.#drop(run);
  }

  /** The followers hear of the edit before it is stored, so no save of theirs can lose it. */
  #edit(run: RunningImport, edit: SlideshowEdit): Promise<void> {
    const { id } = run.created;
    const stored = this.#ports.store.updateSlideshowWith(id, edit).then(
      () => undefined,
      async (error: unknown) => {
        if (error instanceof SlideshowNotFoundError) await this.#drop(run);
        else if (!run.gone) this.#ports.reportError(error);
      },
    );
    for (const listener of this.#followers.get(id) ?? []) listener(edit);
    return stored;
  }

  async #drop(run: RunningImport): Promise<void> {
    if (run.gone) return;
    run.drop();
    this.#runs.delete(run.created.id);
    this.#publish();
    try {
      await run.intake.discard();
    } catch (error) {
      this.#ports.reportError(error);
      return;
    }
    this.#ports.deleteAbandonedMedia();
  }

  #publish(): void {
    for (const listener of this.#listeners) listener();
  }
}
