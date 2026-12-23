/**
 * Calls `changed` when `element`'s size differs from the one it had; the observer's first report
 * of an unchanged size is not a change.
 */
export function onSizeChange(element: HTMLElement, changed: () => void, signal: AbortSignal): void {
  let width = element.clientWidth;
  let height = element.clientHeight;
  const observer = new ResizeObserver(() => {
    if (element.clientWidth === width && element.clientHeight === height) return;
    width = element.clientWidth;
    height = element.clientHeight;
    changed();
  });
  observer.observe(element);
  signal.addEventListener("abort", () => observer.disconnect(), { once: true });
}
