import { orderByCaptureDate } from "../compose/order-by-capture-date";
import type { StoredPicture } from "./stored-slideshow";

export const BY_CAPTURE_DATE = "byCaptureDate";
export const AT_END = "atEnd";

/** Where pictures added to a slideshow in its own order go (docs/dev/app/slideshow-editing/ADDING_PICTURES.md, Adding pictures). */
export type AddedPlacement = typeof BY_CAPTURE_DATE | typeof AT_END;

export const DEFAULT_ADDED_PLACEMENT: AddedPlacement = BY_CAPTURE_DATE;

/** Each goes after the latest picture taken no later than it; one older than all goes first. */
export function placeByCaptureDate(
  pictures: readonly StoredPicture[],
  added: readonly StoredPicture[],
): StoredPicture[] {
  const times = pictures.map(({ capturedAt }) => Date.parse(capturedAt));
  const oldest = times.indexOf(Math.min(...times));
  const before = new Map<number, StoredPicture[]>();
  const after = new Map<number, StoredPicture[]>();
  for (const picture of orderByCaptureDate(added)) {
    const anchor = indexOfLatestTakenBy(times, Date.parse(picture.capturedAt));
    const [spots, index] = anchor === null ? [before, oldest] : [after, anchor];
    spots.set(index, [...(spots.get(index) ?? []), picture]);
  }
  const placed = pictures.flatMap((picture, index) => [
    ...(before.get(index) ?? []),
    picture,
    ...(after.get(index) ?? []),
  ]);
  return pictures.length === 0 ? orderByCaptureDate(added) : placed;
}

function indexOfLatestTakenBy(times: readonly number[], limit: number): number | null {
  let latest: number | null = null;
  times.forEach((time, index) => {
    if (time <= limit && (latest === null || time >= (times[latest] ?? time))) latest = index;
  });
  return latest;
}
