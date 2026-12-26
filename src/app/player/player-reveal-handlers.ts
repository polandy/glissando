import { flushSync } from "svelte";
import {
  KEYBOARD_FOCUS,
  tapReveal,
  type ControlsVisibility,
} from "../../ui-kit/controls-visibility";

const FOCUSABLE = "button:not(:disabled), input:not(:disabled)";

/** Mouse move or Tab shows the controls; keyboard focus (`:focus-visible`) inside holds them. */
export function playerRevealHandlers(controls: ControlsVisibility, root: () => HTMLElement) {
  // Hidden controls are inert and the page would take the Tab, so focus their first (or last).
  const onTab = (event: KeyboardEvent): void => {
    if (event.key !== "Tab") {
      return;
    }
    controls.reveal();
    if (root().contains(document.activeElement)) {
      return;
    }
    flushSync();
    const focusable = root().querySelectorAll<HTMLElement>(FOCUSABLE);
    const target = event.shiftKey ? focusable[focusable.length - 1] : focusable[0];
    if (target !== undefined) {
      event.preventDefault();
      target.focus();
    }
  };
  const tap = tapReveal(controls);
  const handlers = {
    onpointerdown: tap.onpointerdown,
    onpointermove: tap.onpointermove,
    onfocusin: (event: FocusEvent) => {
      controls.hold(event.target instanceof Element && event.target.matches(KEYBOARD_FOCUS));
    },
    onfocusout: (event: FocusEvent) => {
      if (!(event.relatedTarget instanceof Node && root().contains(event.relatedTarget))) {
        controls.hold(false);
      }
    },
  };
  return { handlers, onTab, onStageClick: tap.onclick };
}
