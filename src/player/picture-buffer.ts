import type { Size } from "./ken-burns";
import type { PictureLoader, SlideRenderer } from "./ports";

/** Slides loaded beyond the last one on screen, unless the player is told otherwise. */
const DEFAULT_PICTURES_AHEAD = 1;

export class SlideshowLoadError extends Error {
  constructor(src: string, cause: unknown) {
    super(`the picture ${src} could not be loaded`, { cause });
    this.name = "SlideshowLoadError";
  }
}

/** Holds only the slides on screen and the next ones, so memory stays bounded. */
export class PictureBuffer<Picture extends Size> {
  /** One or two sources per slide: its own picture, and its partner's if it is paired. */
  readonly #sources: readonly (readonly string[])[];
  readonly #loader: PictureLoader<Picture>;
  readonly #renderer: SlideRenderer<Picture>;
  readonly #picturesAhead: number;
  readonly #loading = new Map<number, Promise<void>>();
  readonly #loaded = new Map<number, readonly Picture[]>();
  readonly #aborts = new Map<number, AbortController>();
  #wanted = new Set<number>();

  constructor(
    sources: readonly (readonly string[])[],
    loader: PictureLoader<Picture>,
    renderer: SlideRenderer<Picture>,
    picturesAhead = DEFAULT_PICTURES_AHEAD,
  ) {
    if (!Number.isInteger(picturesAhead) || picturesAhead < 0) {
      throw new RangeError(
        `picturesAhead is ${picturesAhead}; set a whole number of slides, 0 or more`,
      );
    }
    this.#sources = sources;
    this.#loader = loader;
    this.#renderer = renderer;
    this.#picturesAhead = picturesAhead;
  }

  /** A slide's own picture, and its partner's if it is paired; undefined until both are loaded. */
  get(index: number): readonly Picture[] | undefined {
    return this.#loaded.get(index);
  }

  /** The loaded pictures of the slides after the last one `onScreen`, nearest first. */
  loadedAfter(
    onScreen: readonly number[],
  ): { readonly index: number; readonly pictures: readonly Picture[] }[] {
    const lastOnScreen = Math.max(...onScreen);
    return [...this.#loaded]
      .filter(([index]) => index > lastOnScreen)
      .sort(([left], [right]) => left - right)
      .map(([index, pictures]) => ({ index, pictures }));
  }

  /** Rejects with `SlideshowLoadError` if a slide on screen fails. */
  keep(onScreen: readonly number[]): Promise<void> {
    const first = Math.min(...onScreen);
    const last = Math.min(this.#sources.length - 1, Math.max(...onScreen) + this.#picturesAhead);
    this.#wanted = new Set(Array.from({ length: last - first + 1 }, (_, offset) => first + offset));
    for (const index of [...this.#aborts.keys()].filter((running) => !this.#wanted.has(running))) {
      this.#cancel(index);
    }
    for (const index of [...this.#loaded.keys()].filter((loaded) => !this.#wanted.has(loaded))) {
      this.#unload(index);
    }
    for (const index of this.#wanted) {
      this.#load(index).catch(ignorePreloadFailure);
    }
    return Promise.all(onScreen.map((index) => this.#load(index))).then(() => undefined);
  }

  clear(): void {
    this.#wanted = new Set();
    for (const index of [...this.#aborts.keys()]) {
      this.#cancel(index);
    }
    for (const index of [...this.#loaded.keys()]) {
      this.#unload(index);
    }
  }

  #load(index: number): Promise<void> {
    const existing = this.#loading.get(index);
    if (existing !== undefined) {
      return existing;
    }
    const srcs = this.#sources[index];
    if (srcs === undefined) {
      throw new RangeError(`no slide at index ${index}`);
    }
    const controller = new AbortController();
    this.#aborts.set(index, controller);
    const loads = srcs.map((src) => this.#loadOne(src, controller.signal));
    // Settles every load first, so a pair whose partner fails still releases the loaded picture.
    const loading = Promise.allSettled(loads).then((results) => {
      const pictures = results.flatMap((result) =>
        result.status === "fulfilled" ? [result.value] : [],
      );
      if (controller.signal.aborted) {
        pictures.forEach((picture) => this.#loader.release(picture));
        return;
      }
      this.#aborts.delete(index);
      const failure = results.find((result) => result.status === "rejected");
      if (failure === undefined && this.#wanted.has(index)) {
        this.#loaded.set(index, pictures);
        return;
      }
      this.#loading.delete(index);
      pictures.forEach((picture) => this.#loader.release(picture));
      if (failure !== undefined) {
        throw failure.reason;
      }
    });
    this.#loading.set(index, loading);
    return loading;
  }

  #loadOne(src: string, signal: AbortSignal): Promise<Picture> {
    return this.#loader.load(src, signal).catch((cause: unknown) => {
      throw new SlideshowLoadError(src, cause);
    });
  }

  #cancel(index: number): void {
    this.#aborts.get(index)?.abort();
    this.#aborts.delete(index);
    this.#loading.delete(index);
  }

  #unload(index: number): void {
    const pictures = this.#loaded.get(index);
    this.#loaded.delete(index);
    this.#loading.delete(index);
    pictures?.forEach((picture) => {
      this.#renderer.forget(picture);
      this.#loader.release(picture);
    });
  }
}

/** A failed load is forgotten, so it is retried and reported once its slide is on screen. */
function ignorePreloadFailure(): void {
  return;
}
