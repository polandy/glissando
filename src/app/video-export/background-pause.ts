import type { Clock } from "../../player";

/** A longer gap without a frame on a hidden page is the browser holding it still. */
const STALL_MS = 5_000;

/** Tells a hidden page whose export stood still from one on which it worked on. */
export function createBackgroundPause(source: Clock) {
  /** When the hidden page was last seen at work: the hiding, then each frame. */
  let workedAt: number | null = null;
  let stalled = false;
  let stoodStillMs = 0;
  const runningStallMs = (): number => {
    const gap = workedAt === null ? 0 : source.now() - workedAt;
    return gap > STALL_MS ? gap : 0;
  };
  const noteStall = (): void => {
    const stall = runningStallMs();
    stoodStillMs += stall;
    stalled ||= stall > 0;
  };
  /** Leaves the stalls out. */
  const clock: Clock = { now: () => source.now() - stoodStillMs - runningStallMs() };
  return {
    clock,
    hidden(): void {
      workedAt = source.now();
      stalled = false;
    },
    /** A frame finished. */
    frame(): void {
      if (workedAt === null) return;
      noteStall();
      workedAt = source.now();
    },
    /** Whether the work stood still while the page was hidden. */
    shown(): boolean {
      if (workedAt === null) return false;
      noteStall();
      workedAt = null;
      return stalled;
    },
  };
}
