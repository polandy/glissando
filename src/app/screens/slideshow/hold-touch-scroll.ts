/** Window touchmove is passive by default, so a lifted touch needs this to stop page scrolling. */
export function holdTouchScroll(lifted: () => boolean): () => void {
  const preventWhileLifted = (event: TouchEvent): void => {
    if (lifted()) {
      event.preventDefault();
    }
  };
  window.addEventListener("touchmove", preventWhileLifted, { passive: false });
  return () => window.removeEventListener("touchmove", preventWhileLifted);
}
