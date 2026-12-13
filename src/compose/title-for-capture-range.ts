/** E.g. "July 2025" or "June–August 2025". */
export function titleForCaptureRange(capturedAt: readonly string[], locale: string): string {
  if (capturedAt.length === 0) {
    throw new RangeError("capturedAt: expected at least one date, got an empty list");
  }

  const timestamps = capturedAt.map((value) => Date.parse(value));
  if (timestamps.some(Number.isNaN)) {
    throw new RangeError("capturedAt: expected valid dates, got an unparsable one");
  }
  const earliest = new Date(timestamps.reduce((a, b) => Math.min(a, b)));
  const latest = new Date(timestamps.reduce((a, b) => Math.max(a, b)));

  return new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).formatRange(earliest, latest);
}
