import type { StoredPicture } from "../library/stored-slideshow";

/** Ties break by file name, then input order, so the same import gives the same order. */
export function orderByCaptureDate(pictures: readonly StoredPicture[]): StoredPicture[] {
  return pictures
    .map((picture, index) => ({ picture, index }))
    .sort((a, b) => {
      const byCapturedAt = Date.parse(a.picture.capturedAt) - Date.parse(b.picture.capturedAt);
      if (byCapturedAt !== 0) {
        return byCapturedAt;
      }
      if (a.picture.fileName !== b.picture.fileName) {
        return a.picture.fileName < b.picture.fileName ? -1 : 1;
      }
      return a.index - b.index;
    })
    .map(({ picture }) => picture);
}
