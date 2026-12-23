/** The CSS custom property `Toast.svelte` adds to its distance from the viewport's bottom. */
const TOAST_CLEARANCE_PROPERTY = "--gl-toast-clearance";

/** The mounted bars of each document: several can share it, and one leaving keeps the others'. */
const mountedBars = new WeakMap<Document, Set<HTMLElement>>();

function publishClearance(document: Document, bars: ReadonlySet<HTMLElement>): void {
  const root = document.documentElement;
  if (bars.size === 0) {
    root.style.removeProperty(TOAST_CLEARANCE_PROPERTY);
    return;
  }
  const rooms = [...bars].map((bar) => root.clientHeight - bar.getBoundingClientRect().top);
  root.style.setProperty(TOAST_CLEARANCE_PROPERTY, `${Math.max(0, ...rooms)}px`);
}

/** Toasts rise above a mounted bottom bar, measured to its top so an inset bar is cleared too. */
export function keepToastsClear(bar: HTMLElement): { destroy(): void } {
  const document = bar.ownerDocument;
  const view = document.defaultView;
  const bars = mountedBars.get(document) ?? new Set<HTMLElement>();
  mountedBars.set(document, bars.add(bar));
  const publish = () => publishClearance(document, bars);
  publish();
  const observer = new ResizeObserver(publish);
  observer.observe(bar);
  // A bar in the page's flow also moves when the page scrolls or its content changes height.
  observer.observe(document.body);
  view?.addEventListener("resize", publish);
  view?.addEventListener("scroll", publish, { passive: true });
  return {
    destroy() {
      observer.disconnect();
      view?.removeEventListener("resize", publish);
      view?.removeEventListener("scroll", publish);
      bars.delete(bar);
      publish();
    },
  };
}
