export type PictureFailureStage = "read" | "decode" | "tooLarge";

/** A picture file the browser cannot read or decode; the import skips it. */
export class UnreadablePictureError extends Error {
  constructor(
    readonly fileName: string,
    readonly stage: PictureFailureStage,
    options?: ErrorOptions,
  ) {
    super(
      stage === "tooLarge"
        ? `the picture "${fileName}" is over the import's size limit`
        : `the browser cannot ${stage} the picture "${fileName}"`,
      options,
    );
    this.name = "UnreadablePictureError";
  }
}

/** E.g. a lapsed picker permission (Android Chrome) or a file moved after picking. */
const NOT_READABLE = "NotReadableError";

/** Reads a file's first bytes; a file the browser cannot read rejects with `UnreadablePictureError`. */
export async function readPictureHead(file: File, byteCount: number): Promise<ArrayBuffer> {
  try {
    return await file.slice(0, byteCount).arrayBuffer();
  } catch (error) {
    if (error instanceof DOMException && error.name === NOT_READABLE) {
      throw new UnreadablePictureError(file.name, "read", { cause: error });
    }
    throw error;
  }
}
