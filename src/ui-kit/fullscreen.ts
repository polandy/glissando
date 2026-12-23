export function enterFullscreen(element: HTMLElement): void {
  if (!document.fullscreenEnabled || document.fullscreenElement !== null) {
    return;
  }
  requestFullscreen(element);
}

/** A refusal is expected (no gesture, iPhone Safari), so it is logged at debug, never thrown. */
function requestFullscreen(element: HTMLElement): void {
  element.requestFullscreen().catch((error: unknown) => {
    console.debug("the browser refused fullscreen", error);
  });
}

/** Read from the element's root: the document reports a shadow host for anything inside it. */
export function isFullscreen(element: HTMLElement): boolean {
  const root = element.getRootNode() as Partial<DocumentOrShadowRoot>;
  return root.fullscreenElement === element;
}

export function exitFullscreen(): void {
  if (document.fullscreenElement === null) {
    return;
  }
  document.exitFullscreen().catch((error: unknown) => {
    console.debug("the browser did not leave fullscreen", error);
  });
}

/** Another element's full screen, such as a host page's, stays: the browser stacks the two. */
export function toggleFullscreen(element: HTMLElement): void {
  if (isFullscreen(element)) {
    exitFullscreen();
  } else if (document.fullscreenEnabled) {
    requestFullscreen(element);
  }
}

/** Whether the browser can put an element into fullscreen at all (iPhone Safari cannot). */
export function canFullscreen(): boolean {
  return document.fullscreenEnabled;
}
