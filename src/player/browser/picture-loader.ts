import type { PictureLoader } from "../ports";

/** A decoded picture, drawable by both the WebGL and the DOM renderer. */
export interface BrowserPicture {
  readonly element: HTMLImageElement;
  readonly width: number;
  readonly height: number;
}

/**
 * Reads a picture's bytes for a slide's `image.src`, e.g. from local storage by media id.
 * `signal` aborts when the player no longer wants the picture (it moved on or was destroyed);
 * the player always passes one.
 */
export type OpenPicture = (src: string, signal?: AbortSignal) => Promise<Blob>;

export interface ObjectUrlPort {
  create(blob: Blob): string;
  revoke(url: string): void;
}

/** Where pictures come from when a slide's `src` is no URL the browser can load itself. */
export interface PictureSource {
  readonly openPicture: OpenPicture;
  readonly urls: ObjectUrlPort;
}

/** Reads each picture's bytes only on load, so a long slideshow holds just the buffered ones. */
export class ImageElementLoader implements PictureLoader<BrowserPicture> {
  readonly #source: PictureSource | null;
  readonly #objectUrls = new WeakMap<HTMLImageElement, string>();

  constructor(source: PictureSource | null = null) {
    this.#source = source;
  }

  async load(src: string, signal?: AbortSignal): Promise<BrowserPicture> {
    const element = new Image();
    element.decoding = "async";
    if (this.#source === null) {
      element.src = src;
      await element.decode();
    } else {
      const bytes = await this.#source.openPicture(src, signal);
      signal?.throwIfAborted();
      const url = this.#source.urls.create(bytes);
      this.#objectUrls.set(element, url);
      element.src = url;
      try {
        await element.decode();
      } catch (error) {
        this.#revoke(element);
        throw error;
      }
    }
    return { element, width: element.naturalWidth, height: element.naturalHeight };
  }

  release(picture: BrowserPicture): void {
    picture.element.removeAttribute("src");
    this.#revoke(picture.element);
  }

  /** Nothing to free: each picture is freed on its release. */
  dispose(): void {
    return;
  }

  #revoke(element: HTMLImageElement): void {
    const url = this.#objectUrls.get(element);
    if (url !== undefined) {
      this.#objectUrls.delete(element);
      this.#source?.urls.revoke(url);
    }
  }
}
