/**
 * What each tile shows of its capture moment: the date where the day changes (and on the first
 * tile), or the time of day on every tile when all pictures share one day. Other tiles show nothing.
 */
export function tileStamps(
  capturedAts: readonly string[],
  format: { date: (iso: string) => string; time: (iso: string) => string },
): string[] {
  const days = capturedAts.map(format.date);
  if (new Set(days).size <= 1) return capturedAts.map(format.time);
  return days.map((day, index) => (index === 0 || day !== days[index - 1] ? day : ""));
}
