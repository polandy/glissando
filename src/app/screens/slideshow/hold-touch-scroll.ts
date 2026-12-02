/** Stops page scroll under a lifted touch (window touchmove is passive); returns its removal. */
export function holdTouchScroll(lifted: () => boolean): () => void {
  const preventWhileLifted = (event: TouchEvent): void => {
    if (lifted()) {
      event.preventDefault();
    }
  };
  window.addEventListener("touchmove", preventWhileLifted, { passive: false });
  return () => window.removeEventListener("touchmove", preventWhileLifted);
}
