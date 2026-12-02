/** The CSS custom property `Toast.svelte` adds to its distance from the viewport's bottom. */
const TOAST_CLEARANCE_PROPERTY = "--gl-toast-clearance";

/** Toasts rise above a mounted bottom bar, measured to its top so an inset bar is cleared too. */
export function keepToastsClear(bar: HTMLElement): { destroy(): void } {
  const root = bar.ownerDocument.documentElement;
  const view = bar.ownerDocument.defaultView;
  const publish = () =>
    root.style.setProperty(
      TOAST_CLEARANCE_PROPERTY,
      `${root.clientHeight - bar.getBoundingClientRect().top}px`,
    );
  publish();
  const observer = new ResizeObserver(publish);
  observer.observe(bar);
  view?.addEventListener("resize", publish);
  return {
    destroy() {
      observer.disconnect();
      view?.removeEventListener("resize", publish);
      root.style.removeProperty(TOAST_CLEARANCE_PROPERTY);
    },
  };
}
