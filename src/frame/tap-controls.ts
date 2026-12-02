import type { Scheduler } from "../ui-kit/scheduler";

/** How long a tap keeps the exit pill and bottom bar on screen before they hide themselves. */
export const CONTROLS_VISIBLE_MS = 4000;

/** A tap shows the controls a few seconds, another hides them, Esc/back hide them for good. */
export class TapControls {
  readonly #scheduler: Scheduler;
  readonly #visibleMs: number;
  readonly #listeners = new Set<(visible: boolean) => void>();
  #visible = false;
  #cancelTimeout: (() => void) | null = null;

  /** A `visibleMs` longer than the default lets an e2e case work without racing the auto-hide. */
  constructor(scheduler: Scheduler, visibleMs: number = CONTROLS_VISIBLE_MS) {
    this.#scheduler = scheduler;
    this.#visibleMs = visibleMs;
  }

  get visible(): boolean {
    return this.#visible;
  }

  /** Shows the controls with a fresh timeout, or hides them early if already shown. */
  tap(): void {
    if (this.#visible) {
      this.hide();
      return;
    }
    this.#cancelTimeout = this.#scheduler.after(this.#visibleMs, () => this.hide());
    this.#set(true);
  }

  hide(): void {
    if (!this.#visible) {
      return;
    }
    this.#cancelTimeout?.();
    this.#cancelTimeout = null;
    this.#set(false);
  }

  /** Called with every change; returns the unsubscribe function. */
  subscribe(listener: (visible: boolean) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  #set(visible: boolean): void {
    this.#visible = visible;
    for (const listener of this.#listeners) {
      listener(visible);
    }
  }
}
