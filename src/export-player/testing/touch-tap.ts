const POINTER = { bubbles: true, pointerId: 1 } as const;

/** The events of one tap, in the order a browser sends them; a finger rarely holds still. */
export function tap(target: Element, pointerType: typeof TOUCH_POINTER | "mouse", withMove: boolean): void {
  const init = { ...POINTER, pointerType };
  target.dispatchEvent(new PointerEvent("pointerdown", init));
  if (withMove) target.dispatchEvent(new PointerEvent("pointermove", init));
  target.dispatchEvent(new PointerEvent("pointerup", init));
  target.dispatchEvent(new MouseEvent("click", { bubbles: true }));
}
