import { describe, expect, it } from "vitest";
import { createBackgroundPause } from "./background-pause";

function manualClock() {
  const clock = { ms: 0, now: () => clock.ms };
  return clock;
}

const LONG_MS = 60_000;
/** A hidden page's slow but steady frames stay below the stall. */
const FRAME_MS = 1_000;

describe("background pause", () => {
  it("reports a pause when no frame finished while the page was hidden", () => {
    const source = manualClock();
    const pause = createBackgroundPause(source);

    pause.hidden();
    source.ms = LONG_MS;

    expect(pause.shown()).toBe(true);
  });

  it("reports none when frames kept finishing while hidden", () => {
    const source = manualClock();
    const pause = createBackgroundPause(source);

    pause.hidden();
    for (let frame = 0; frame < 10; frame += 1) {
      source.ms += FRAME_MS;
      pause.frame();
    }

    expect(pause.shown()).toBe(false);
    expect(pause.clock.now()).toBe(10 * FRAME_MS);
  });

  it("reports none for a short hide in which no frame finished", () => {
    const source = manualClock();
    const pause = createBackgroundPause(source);

    pause.hidden();
    source.ms = FRAME_MS;

    expect(pause.shown()).toBe(false);
    expect(pause.clock.now()).toBe(FRAME_MS);
  });

  it("leaves out only the stall that follows a frame finished while hidden", () => {
    const source = manualClock();
    const pause = createBackgroundPause(source);

    pause.hidden();
    source.ms = FRAME_MS;
    pause.frame();
    source.ms += LONG_MS;

    expect(pause.shown()).toBe(true);
    expect(pause.clock.now()).toBe(FRAME_MS);
  });

  it("keeps the pause when the stalled frame finishes before the page is shown", () => {
    const source = manualClock();
    const pause = createBackgroundPause(source);

    pause.hidden();
    source.ms = LONG_MS;
    pause.frame();

    expect(pause.shown()).toBe(true);
    expect(pause.clock.now()).toBe(0);
  });

  it("stops its clock during a stall", () => {
    const source = manualClock();
    const pause = createBackgroundPause(source);
    source.ms = 100;

    pause.hidden();
    source.ms += LONG_MS;
    expect(pause.clock.now()).toBe(100);
    pause.shown();
    source.ms += 50;

    expect(pause.clock.now()).toBe(150);
  });
});
