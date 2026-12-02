import { FrameTicker } from "../../../picture-editor/timing/frame-ticker";
import type { MotionPreviewPorts } from "../../../picture-editor/motion-preview";

/** Runs a card's timing once to `targetMs`; `onTick` is capped, so the last frame is settled. */
export class PreviewPlayer {
  #ticker: FrameTicker | null = null;
  #done = false;

  play(ports: MotionPreviewPorts, targetMs: number, onTick: (elapsedMs: number) => void): void {
    this.stop();
    this.#done = false;
    this.#ticker = new FrameTicker(ports, (elapsedMs) => {
      if (this.#done) {
        return;
      }
      onTick(Math.min(elapsedMs, targetMs));
      if (elapsedMs >= targetMs) {
        this.#done = true;
        // The ticker schedules its next frame after this returns, so cancel it a microtask later.
        queueMicrotask(() => this.stop());
      }
    });
  }

  stop(): void {
    this.#done = true;
    this.#ticker?.stop();
    this.#ticker = null;
  }
}
