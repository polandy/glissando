import type { LibraryStore } from "../../library/library-store";
import { SlideshowNotFoundError } from "../../library/library-store";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import { refusedEditOf, type EditRefusal } from "./edit-refusal";

export interface EditSaverPorts {
  readonly store: Pick<LibraryStore, "updateSlideshow">;
  readonly onError: (error: unknown) => void;
  /** The slideshow was deleted meanwhile; called once, and nothing is stored after it. */
  readonly onGone: () => void;
  /** An edit was not applied; the slideshow to show instead is the one the store has. */
  readonly onRefused: (shown: StoredSlideshow, reason: EditRefusal) => void;
}

/** Stores edits in order and tells when all are stored, for a saving mark and for tests. */
export class EditSaver {
  readonly #ports: EditSaverPorts;
  readonly #savingListeners = new Set<(saving: boolean) => void>();
  #unsaved = 0;
  #saving: Promise<void> = Promise.resolve();
  #gone = false;
  /** Raised by a refusal: the edits queued before it were made on the version refused. */
  #generation = 0;
  /** The save or tracked work last in line; the next one starts once it has settled. */
  #queue: Promise<void> = Promise.resolve();
  #inLine = 0;
  /** The version the store has, as far as this saver knows. */
  #saved: StoredSlideshow;

  constructor(initial: StoredSlideshow, ports: EditSaverPorts) {
    this.#saved = initial;
    this.#ports = ports;
  }

  /** The slideshow is no longer stored: further edits are not saved. */
  get gone(): boolean {
    return this.#gone;
  }

  /** An edit is still being stored. */
  get pending(): boolean {
    return this.#unsaved > 0;
  }

  /** The store has this version from another writer; a refused edit falls back to it. */
  adopt(stored: StoredSlideshow): void {
    this.#saved = stored;
  }

  /** `true` once an edit stores, `false` once all are stored or failed; returns its removal. */
  subscribeSaving(listener: (saving: boolean) => void): () => void {
    this.#savingListeners.add(listener);
    return () => this.#savingListeners.delete(listener);
  }

  save(slideshow: StoredSlideshow): void {
    this.#unsaved += 1;
    if (this.#unsaved === 1) {
      this.#notifySaving(true);
    }
    const generation = this.#generation;
    this.#inTurn(async () => {
      try {
        if (generation !== this.#generation) return;
        await this.#ports.store.updateSlideshow(slideshow);
        this.#saved = slideshow;
      } catch (error) {
        this.#failed(error);
      } finally {
        this.#unsaved -= 1;
        if (this.#unsaved === 0) {
          this.#notifySaving(false);
        }
      }
    });
  }

  /** Other store work, e.g. a claim or release, runs in turn with the saves; its failure is reported. */
  track(work: () => Promise<void>): void {
    this.#inTurn(() => work().catch(this.#ports.onError));
  }

  /** Resolves once every edit made so far is stored (or reported as failed). */
  settled(): Promise<void> {
    return this.#saving;
  }

  /** Starts `work` at once when nothing is in line, so the store gets it in call order. */
  #inTurn(work: () => Promise<void>): void {
    this.#inLine += 1;
    const turn = (this.#inLine === 1 ? work() : this.#queue.then(work)).then(() => {
      this.#inLine -= 1;
    });
    this.#queue = turn;
    this.#saving = Promise.all([this.#saving, turn]).then(() => undefined);
  }

  #failed(error: unknown): void {
    const refused = refusedEditOf(error);
    if (error instanceof SlideshowNotFoundError) {
      this.#goneMeanwhile();
    } else if (refused?.reason === "changed") {
      this.#generation += 1;
      this.#saved = refused.current;
      this.#ports.onRefused(refused.current, "changed");
    } else if (refused?.reason === "unavailable") {
      this.#generation += 1;
      this.#ports.onRefused(this.#saved, "unavailable");
    } else {
      this.#ports.onError(error);
    }
  }

  #goneMeanwhile(): void {
    if (this.#gone) {
      return;
    }
    this.#gone = true;
    this.#ports.onGone();
  }

  #notifySaving(saving: boolean): void {
    for (const listener of this.#savingListeners) {
      listener(saving);
    }
  }
}
