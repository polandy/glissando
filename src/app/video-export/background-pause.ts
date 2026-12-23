import type { Clock } from "../../player";

/** Tells a hidden stretch in which the export stood still from one in which it worked on. */
export function createBackgroundPause(source: Clock) {
  let hiddenSince: { readonly ms: number; readonly framesDone: number } | null = null;
  let stoodStillMs = 0;
  const clock: Clock = { now: () => (hiddenSince?.ms ?? source.now()) - stoodStillMs };
  return {
    /** Stands still while the page is hidden; a stretch in which frames finished counts again. */
    clock,
    hidden(framesDone: number): void {
      hiddenSince = { ms: source.now(), framesDone };
    },
    /** Whether the stretch that just ended was a pause. */
    shown(framesDone: number): boolean {
      const paused = hiddenSince !== null && framesDone === hiddenSince.framesDone;
      if (paused && hiddenSince !== null) stoodStillMs += source.now() - hiddenSince.ms;
      hiddenSince = null;
      return paused;
    },
  };
}
