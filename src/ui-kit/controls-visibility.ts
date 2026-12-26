import type { Scheduler } from "./scheduler";

export const CONTROLS_HIDE_DELAY_MS = 2500;

/** Matches the focus that holds the controls: a keyboard's, not a click's. */
export const KEYBOARD_FOCUS = ":focus-visible";

/** A tap toggles; playing, they hide when idle; paused, ended or focused inside, they stay. */
export class ControlsVisibility {
  readonly #scheduler: Scheduler;
  readonly #onChange: (visible: boolean) => void;
  #visible = true;
  #playing = false;
  #held = false;
  #cancelHide: (() => void) | null = null;

  constructor(scheduler: Scheduler, onChange: (visible: boolean) => void) {
    this.#scheduler = scheduler;
    this.#onChange = onChange;
  }

  get visible(): boolean {
    return this.#visible;
  }

  /** Called on every playback tick, so only a change of state may touch the hide delay. */
  setPlaying(playing: boolean): void {
    if (playing === this.#playing) {
      return;
    }
    this.#playing = playing;
    if (playing) {
      this.#armHide();
    } else {
      this.reveal();
    }
  }

  /** While held the controls show and never hide; ending the hold restarts the hide delay. */
  hold(held: boolean): void {
    if (held === this.#held) {
      return;
    }
    this.#held = held;
    this.reveal();
  }

  toggle(): void {
    if (this.#visible && !this.#held) {
      this.#cancel();
      this.#set(false);
    } else {
      this.reveal();
    }
  }

  /** Shows the controls and restarts the hide delay, e.g. after a key press. */
  reveal(): void {
    this.#set(true);
    this.#armHide();
  }

  dispose(): void {
    this.#cancel();
  }

  #armHide(): void {
    this.#cancel();
    if (this.#playing && this.#visible && !this.#held) {
      this.#cancelHide = this.#scheduler.after(CONTROLS_HIDE_DELAY_MS, () => {
        this.#cancelHide = null;
        this.#set(false);
      });
    }
  }

  #cancel(): void {
    this.#cancelHide?.();
    this.#cancelHide = null;
  }

  #set(visible: boolean): void {
    if (visible !== this.#visible) {
      this.#visible = visible;
      this.#onChange(visible);
    }
  }
}

export const TOUCH_POINTER = "touch";

/**
 * Pointer input on the picture area, shared by the app player and the exported page.
 * A finger tap sends a small `pointermove` before its `click`; the move would show the
 * controls and the click would hide them again. So a tap by finger acts on the state it
 * found at pointerdown: hidden controls show and stay, visible ones hide.
 */
export function tapReveal(controls: ControlsVisibility) {
  let hiddenAtTouchDown = false;
  return {
    onpointerdown: (event: PointerEvent): void => {
      hiddenAtTouchDown = event.pointerType === TOUCH_POINTER && !controls.visible;
    },
    onpointermove: (): void => controls.reveal(),
    onclick: (): void => {
      if (hiddenAtTouchDown) {
        hiddenAtTouchDown = false;
        controls.reveal();
      } else {
        controls.toggle();
      }
    },
  };
}
