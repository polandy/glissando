/** The CSS custom property `Toast.svelte` adds to its distance from the viewport's bottom. */
const TOAST_CLEARANCE_PROPERTY = "--gl-toast-clearance";

/** Toasts rise above a mounted bottom bar, measured to its top so an inset bar is cleared too. */
export function keepToastsClear(bar: HTMLElement): { destroy(): void } {
  const root = bar.ownerDocument.documentElement;
  const view = bar.ownerDocument.defaultView;
  const publish = () =>
    root.style.setProperty(
      TOAST_CLEARANCE_PROPERTY,
      `${Math.max(0, root.clientHeight - bar.getBoundingClientRect().top)}px`,
    );
  publish();
  const observer = new ResizeObserver(publish);
  observer.observe(bar);
  // A bar in the page's flow also moves when the page scrolls or its content changes height.
  observer.observe(bar.ownerDocument.body);
  view?.addEventListener("resize", publish);
  view?.addEventListener("scroll", publish, { passive: true });
  return {
    destroy() {
      observer.disconnect();
      view?.removeEventListener("resize", publish);
      view?.removeEventListener("scroll", publish);
      root.style.removeProperty(TOAST_CLEARANCE_PROPERTY);
    },
  };
}
