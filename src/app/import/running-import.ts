import type { StoredPicture, StoredSlideshow } from "../../library/stored-slideshow";
import type { PictureImportState } from "../../import/picture-import";
import type { PictureIntake } from "./picture-intake";

export type SlideshowEdit = (slideshow: StoredSlideshow) => StoredSlideshow;

export interface ImportProgress {
  /** Read so far; one skipped as a duplicate or unreadable counts too. */
  readonly done: number;
  /** The chosen pictures and videos. */
  readonly count: number;
}

export interface RunningImportPorts {
  /** Stores the pictures in the slideshow; never rejects. */
  joined(pictures: readonly StoredPicture[]): Promise<void>;
  /** `progress` changed. */
  changed(): void;
}

/** One import that goes on behind its slideshow. */
export class RunningImport {
  /** Every picture that ever joined the slideshow, as it was then. */
  readonly originals: Map<string, StoredPicture>;
  readonly #touched = new Set<string>();
  readonly #ports: RunningImportPorts;
  #progress: ImportProgress | null = null;
  #noted: { readonly expected: number; readonly arrived: number } | null = null;
  #stored: Promise<unknown> = Promise.resolve();
  #gone = false;
  #stopped = false;
  #unfollow: () => void = () => undefined;

  constructor(
    readonly created: StoredSlideshow,
    readonly intake: PictureIntake,
    ports: RunningImportPorts,
  ) {
    this.#ports = ports;
    this.originals = new Map(created.pictures.map((picture) => [picture.id, picture]));
  }

  get progress(): ImportProgress | null {
    return this.#progress;
  }

  /** The slideshow is deleted. */
  get gone(): boolean {
    return this.#gone;
  }

  get touched(): ReadonlySet<string> {
    return this.#touched;
  }

  /** Lets the pictures join as they come in. */
  follow(): void {
    this.#unfollow = this.intake.pictures.subscribe((state) => {
      this.#join(state.pictures);
      this.#note(state);
      this.#advance(state);
    });
  }

  touch(pictureIds: readonly string[]): void {
    for (const id of pictureIds) this.#touched.add(id);
    this.intake.culling.exempt(pictureIds);
  }

  stop(): void {
    this.#stopped = true;
    this.#progress = null;
    this.intake.pictures.stopAll();
    this.#ports.changed();
  }

  /** Resolves once all is read, checked and stored, with the error that ended the import early. */
  async settled(): Promise<unknown> {
    const failure = await this.intake.settled().then(
      () => null,
      (error: unknown) => error,
    );
    // A failed import still checks the pictures that are in.
    await this.intake.culling.settled();
    await this.#stored;
    return failure;
  }

  drop(): void {
    this.#gone = true;
    this.end();
  }

  end(): void {
    this.#unfollow();
    this.#progress = null;
  }

  #join(pictures: readonly StoredPicture[]): void {
    const fresh = pictures.filter(({ id }) => !this.originals.has(id));
    if (fresh.length === 0) return;
    for (const picture of fresh) this.originals.set(picture.id, picture);
    this.#stored = Promise.all([this.#stored, this.#ports.joined(fresh)]);
  }

  /** Noted only once the pictures so far are stored in the slideshow; after a stop none is missing. */
  #note({ pictures, total, done }: PictureImportState): void {
    const arrived = pictures.length;
    const expected = this.#stopped ? arrived : arrived + total - done;
    if (this.#noted?.expected === expected && this.#noted.arrived === arrived) return;
    this.#noted = { expected, arrived };
    const slideshowId = this.created.id;
    this.#stored = this.#stored.then(() =>
      this.intake.noteRunning({ slideshowId, expectedCount: expected, arrivedCount: arrived }),
    );
  }

  /** The check after the last picture takes pictures out of the import, which is no progress. */
  #advance({ busy, done, total, storageFull, failed }: PictureImportState): void {
    if (this.#stopped) return;
    if (busy || this.#progress === null) this.#progress = { done, count: total };
    else if (!storageFull && !failed) {
      this.#progress = { done: this.#progress.count, count: this.#progress.count };
    }
    this.#ports.changed();
  }
}
