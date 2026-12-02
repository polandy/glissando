import { fitsWithin, THUMBNAIL_BOUND } from "../import/downscale";
import { MAX_THUMBNAIL_BYTES } from "./file-limits";
import { isPictureType } from "./manifest-paths";
import { readPictureHeader, type PictureSize } from "./picture-header";

/** The display picture's own size; a server slideshow's stored size is only Immich's (ADR-0038). */
export async function displaySize(display: Blob, pictureId: string): Promise<PictureSize> {
  const header = await readPictureHeader(display);
  if (header === null) {
    throw new Error(`the display picture of "${pictureId}" has no readable picture header`);
  }
  return header;
}

/** False for a thumbnail opening would refuse (Immich's beyond the bound): made anew instead. */
export async function isCarriedAsItIs(thumbnail: Blob): Promise<boolean> {
  if (!isPictureType(thumbnail.type) || thumbnail.size > MAX_THUMBNAIL_BYTES) {
    return false;
  }
  const header = await readPictureHeader(thumbnail);
  return header !== null && fitsWithin(header, THUMBNAIL_BOUND);
}
