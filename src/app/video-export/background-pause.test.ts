import { describe, expect, it } from "vitest";
import { createBackgroundPause } from "./background-pause";

function manualClock() {
  const clock = { ms: 0, now: () => clock.ms };
  return clock;
}

describe("background pause", () => {
  it("reports a pause when no frame finished while the page was hidden", () => {
    const pause = createBackgroundPause(manualClock());

    pause.hidden(10);

    expect(pause.shown(10)).toBe(true);
  });

  it("reports none when frames kept finishing while hidden", () => {
    const source = manualClock();
    const pause = createBackgroundPause(source);

    pause.hidden(10);
    source.ms = 500;

    expect(pause.shown(12)).toBe(false);
    expect(pause.clock.now()).toBe(500);
  });

  it("stops its clock while the page is hidden", () => {
    const source = manualClock();
    const pause = createBackgroundPause(source);
    source.ms = 100;

    pause.hidden(10);
    source.ms = 60_100;
    expect(pause.clock.now()).toBe(100);
    pause.shown(10);
    source.ms = 60_150;

    expect(pause.clock.now()).toBe(150);
  });
});
