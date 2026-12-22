import type { RgbaPixels } from "../backdrop-blur";
import type { PictureLoader } from "../ports";
import type { OpenPicture } from "./picture-loader";

/** RGBA bytes, so a slice of rows uploads without reading a whole bitmap (ADR-0014). */
export type PixelPicture = RgbaPixels;

/** Decodes a picture's bytes, upright by its EXIF orientation; `WorkerPictureDecoder` is one. */
export interface PictureDecoder {
  decode(bytes: Blob): Promise<PixelPicture>;
  dispose(): void;
}

class PictureFetchError extends Error {
  constructor(src: string, status: number) {
    super(`the picture ${src} did not load: HTTP ${status}`);
    this.name = "PictureFetchError";
  }
}

async function fetchPicture(src: string, signal?: AbortSignal): Promise<Blob> {
  const response = await fetch(src, { signal: signal ?? null });
  if (!response.ok) {
    throw new PictureFetchError(src, response.status);
  }
  return response.blob();
}

/** Decodes with `decoder` on load; released bytes go to the GC (ADR-0014). */
export class PixelLoader implements PictureLoader<PixelPicture> {
  readonly #decoder: PictureDecoder;
  readonly #open: OpenPicture;

  constructor(decoder: PictureDecoder, openPicture: OpenPicture = fetchPicture) {
    this.#decoder = decoder;
    this.#open = openPicture;
  }

  async load(src: string, signal?: AbortSignal): Promise<PixelPicture> {
    const bytes = await this.#open(src, signal);
    signal?.throwIfAborted();
    return this.#decoder.decode(bytes);
  }

  release(): void {
    // The picture holds only bytes, which nothing references once the buffer drops it.
  }

  dispose(): void {
    this.#decoder.dispose();
  }
}
