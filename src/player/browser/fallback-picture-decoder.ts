import { pixelsOf } from "./bitmap-pixels";
import type { PictureDecoder, PixelPicture } from "./pixel-loader";
import { PictureDecodeError } from "./worker-picture-decoder";

/** Switches to `fallback` for good once `primary` fails a picture that `fallback` decodes. */
export class FallbackPictureDecoder implements PictureDecoder {
  readonly #primary: PictureDecoder;
  readonly #fallback: PictureDecoder;
  #primaryFailed = false;
  #disposed = false;

  constructor(primary: PictureDecoder, fallback: PictureDecoder) {
    this.#primary = primary;
    this.#fallback = fallback;
  }

  async decode(bytes: Blob): Promise<PixelPicture> {
    if (this.#disposed) throw disposedError();
    if (this.#primaryFailed) return this.#keptIfLive(await this.#fallback.decode(bytes));
    let primaryError: unknown;
    try {
      return await this.#primary.decode(bytes);
    } catch (error: unknown) {
      primaryError = error;
    }
    // Disposal rejects the primary's pending decodes; they are not the primary's failures.
    if (this.#disposed) throw primaryError;
    let picture: PixelPicture;
    try {
      picture = await this.#fallback.decode(bytes);
    } catch (fallbackError: unknown) {
      throw new AggregateError(
        [primaryError, fallbackError],
        "neither picture decoder could decode the picture",
        { cause: fallbackError },
      );
    }
    this.#switchToFallback();
    return this.#keptIfLive(picture);
  }

  dispose(): void {
    this.#disposed = true;
    this.#primary.dispose();
    this.#fallback.dispose();
  }

  #keptIfLive(picture: PixelPicture): PixelPicture {
    if (!this.#disposed) return picture;
    throw disposedError();
  }

  #switchToFallback(): void {
    if (this.#primaryFailed) return;
    this.#primaryFailed = true;
    this.#primary.dispose();
  }
}

function disposedError(): PictureDecodeError {
  return new PictureDecodeError("The picture decoder was disposed");
}

/** Decodes on the main thread, upright by its EXIF orientation. */
export const mainThreadPictureDecoder: PictureDecoder = {
  async decode(bytes) {
    try {
      return pixelsOf(await createImageBitmap(bytes, { imageOrientation: "from-image" }));
    } catch (error) {
      throw new PictureDecodeError(error instanceof Error ? error.message : String(error), {
        cause: error,
      });
    }
  },
  dispose() {
    // It holds nothing.
  },
};
