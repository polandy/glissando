/** Injected so a test says when the list's end is in view, not scrolling; returns the stop. */
export type EndObserver = (element: Element, onVisible: () => void) => () => void;

/** How far below the viewport the next page is asked for, so it is there before it is needed. */
const LOOK_AHEAD = "0px 0px 400px 0px";

export const browserEndObserver: EndObserver = (element, onVisible) => {
  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) onVisible();
    },
    { rootMargin: LOOK_AHEAD },
  );
  observer.observe(element);
  return () => observer.disconnect();
};
