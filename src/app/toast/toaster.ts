import type { Scheduler } from "../../ui-kit/scheduler";
import { sameRoute, type Route } from "../navigation/route";

export const TOAST_DURATION_MS = 6000;

export const INFO_TONE = "info";
export const ERROR_TONE = "error";
export type ToastTone = typeof INFO_TONE | typeof ERROR_TONE;

export interface ToastAction {
  readonly label: string;
  readonly run: () => void;
}

export interface ToastMessage {
  readonly text: string;
  readonly tone: ToastTone;
  readonly action?: ToastAction;
  /** The screen the toast speaks about; it ends once the app leaves it (see `follow`). */
  readonly route?: Route;
  /** Called once the toast goes without its action run: expired, dismissed, replaced or left. */
  readonly onClosed?: () => void;
}

/** One toast at a time: a new one replaces the shown one; one without an action expires. */
export class Toaster {
  readonly #scheduler: Scheduler;
  readonly #listeners = new Set<(toast: ToastMessage | null) => void>();
  #current: ToastMessage | null = null;
  #cancelTimeout: (() => void) | null = null;

  constructor(scheduler: Scheduler) {
    this.#scheduler = scheduler;
  }

  get current(): ToastMessage | null {
    return this.#current;
  }

  show(toast: ToastMessage): void {
    this.#cancelTimeout?.();
    this.#cancelTimeout =
      toast.action === undefined
        ? this.#scheduler.after(TOAST_DURATION_MS, () => this.dismiss())
        : null;
    this.#set(toast);
  }

  dismiss(): void {
    this.#cancelTimeout?.();
    this.#cancelTimeout = null;
    this.#set(null);
  }

  /** The app is now on `route`: a toast tied to another screen ends, so it lies over no other. */
  follow(route: Route): void {
    const tiedTo = this.#current?.route;
    if (tiedTo !== undefined && !sameRoute(tiedTo, route)) {
      this.dismiss();
    }
  }

  /** Runs the shown toast's action; dismissing first lets the action show a follow-up toast. */
  act(): void {
    const action = this.#current?.action;
    if (action === undefined) {
      throw new Error("the shown toast has no action to run");
    }
    this.#cancelTimeout?.();
    this.#cancelTimeout = null;
    this.#set(null, { acted: true });
    action.run();
  }

  /** Called with every change; returns the unsubscribe function. */
  subscribe(listener: (toast: ToastMessage | null) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  #set(toast: ToastMessage | null, { acted = false } = {}): void {
    const previous = this.#current;
    this.#current = toast;
    for (const listener of this.#listeners) {
      listener(toast);
    }
    if (previous !== null && previous !== toast && !acted) {
      previous.onClosed?.();
    }
  }
}
