import { afterEach, describe, expect, it, vi } from "vitest";
import { CONTROLS_HIDE_DELAY_MS } from "../ui-kit/controls-visibility";
import { FakeScheduler } from "../ui-kit/testing/fake-scheduler";
import { tap } from "./testing/touch-tap";
import { stateReached } from "./testing/page-frame";
import { ENDLESS, openView, playable, playerIn } from "./testing/page-player-harness";

afterEach(() => vi.restoreAllMocks());

async function playingWithHiddenControls() {
  const scheduler = new FakeScheduler();
  const view = openView();
  const reached = stateReached(document, "playing", []);
  playerIn(view, {}, scheduler).show(await playable(ENDLESS), { atSeconds: 0, play: true });
  await reached;
  scheduler.advance(CONTROLS_HIDE_DELAY_MS);
  const controls = () => document.documentElement.dataset["controls"];
  expect(controls()).toBe("hidden");
  return { scheduler, view, controls };
}

describe("a tap on the exported page while it plays", () => {
  it.each([true, false])(
    "by finger (with a move: %s) shows the controls until the idle delay, a second tap hides them",
    async (withMove) => {
      const { scheduler, view, controls } = await playingWithHiddenControls();

      tap(view.stage, "touch", withMove);
      expect(controls()).toBe("shown");
      scheduler.advance(CONTROLS_HIDE_DELAY_MS - 1);
      expect(controls()).toBe("shown");
      scheduler.advance(1);
      expect(controls()).toBe("hidden");

      tap(view.stage, "touch", withMove);
      expect(controls()).toBe("shown");
      tap(view.stage, "touch", withMove);
      expect(controls()).toBe("hidden");
    },
  );

  it("by mouse still shows on the move and toggles on the click", async () => {
    const { view, controls } = await playingWithHiddenControls();

    tap(view.stage, "mouse", true);
    expect(controls()).toBe("hidden");
    tap(view.stage, "mouse", false);
    expect(controls()).toBe("shown");
  });
});
