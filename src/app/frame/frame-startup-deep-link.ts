import type { Navigator, Route } from "../navigation/navigator";
import type { ServerLibraryState } from "../../server-library/server-library-availability";

export interface FrameDeepLinkAvailability {
  /** Replayed on subscribe (`ServerLibraryAvailability`), so there is no ordering race to win. */
  subscribe(listener: (state: ServerLibraryState) => void): () => void;
}

/** Waits for the server library, opens only from start, clears the hash so reloads don't replay. */
export function openDeepLinkedFrame(
  albumId: string,
  availability: FrameDeepLinkAvailability,
  navigator: Pick<Navigator, "route" | "open">,
  clearDeepLinkHash: () => void,
): () => void {
  let resolved = false;
  return availability.subscribe((state) => {
    if (resolved || state.kind !== "on") {
      return;
    }
    resolved = true;
    clearDeepLinkHash();
    if (navigator.route.screen === "start") {
      const frameSetup: Route = { screen: "frameSetup" };
      navigator.open(frameSetup);
      navigator.open({ screen: "frame", albumId });
    }
  });
}

/** Drops `#frame=<albumId>` from the address bar without touching `history.state`. */
export function browserClearDeepLinkHash(window: Window): () => void {
  return () => {
    const url = window.location.pathname + window.location.search;
    window.history.replaceState(window.history.state, "", url);
  };
}
