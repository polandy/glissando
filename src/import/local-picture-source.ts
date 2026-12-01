import type { DecodedPicture } from "./downscale";
import type { PictureExif } from "./picture-exif";
import type { PictureSource } from "./picture-source";
import { UnreadablePictureError } from "./unreadable-picture";

/** Each is tried twice, except a picture that is too large. */
export interface LocalPictureReaders {
  decode(file: File): Promise<DecodedPicture>;
  exif(file: File): Promise<PictureExif>;
}

/** Android Chrome fails reads intermittently; an over-limit picture would fail again. */
async function retryOnce<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (!(error instanceof UnreadablePictureError) || error.stage === "tooLarge") {
      throw error;
    }
    return operation();
  }
}

/** EXIF is read once and kept, so a file that turns unreadable keeps its GPS. */
export function localPictureSource(file: File, readers: LocalPictureReaders): PictureSource {
  let exif: Promise<PictureExif> | undefined;
  const readExif = (): Promise<PictureExif> => (exif ??= retryOnce(() => readers.exif(file)));
  return {
    fileName: file.name,
    mimeType: file.type,
    identify: async () => ({
      fileName: file.name,
      capturedAt: (await readExif()).capturedAt,
      fileBytes: file.size,
    }),
    read: async () => {
      const decoded = await retryOnce(() => readers.decode(file));
      const { gps } = await readExif();
      return { decoded, focus: null, ...(gps === null ? {} : { gps }) };
    },
  };
}
