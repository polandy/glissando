/** Screen readers hear a long job in steps of this many percent, not on every tick. */
const ANNOUNCE_STEP_PERCENT = 10;

const PERCENT = 100;

/** The share done (0–1), rounded down to the announcement step. */
export function announcedPercent(fraction: number): number {
  const percent = Math.min(PERCENT, Math.max(0, fraction * PERCENT));
  return Math.floor(percent / ANNOUNCE_STEP_PERCENT) * ANNOUNCE_STEP_PERCENT;
}
