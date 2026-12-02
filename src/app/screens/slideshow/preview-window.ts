/** The Mood sheet's preview loops on four units: the first, or those around the first lift. */
export const PREVIEW_PICTURE_COUNT = 4;

/** How many pictures the preview's window starts before a lift it centres on. */
const UNITS_BEFORE_LIFT = 2;

/** Clamped so the window stays inside `[0, pictureCount)`; the first picture without a lift. */
export function previewWindowStartIndex(
  pictureCount: number,
  firstLiftUnitIndex: number | undefined,
): number {
  if (firstLiftUnitIndex === undefined) {
    return 0;
  }
  const lastStart = Math.max(0, pictureCount - PREVIEW_PICTURE_COUNT);
  return Math.min(lastStart, Math.max(0, firstLiftUnitIndex - UNITS_BEFORE_LIFT));
}
