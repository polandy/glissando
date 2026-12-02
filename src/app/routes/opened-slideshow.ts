import type { LibraryStore } from "../../library/library-store";
import { findSlideshowHome, type RouteStore } from "./slideshow-home";
import type { SlideshowHome } from "./slideshow-storage";

/** A slideshow opened by id, with the store of where it lives. */
export interface OpenedSlideshow {
  readonly home: SlideshowHome;
  readonly store: RouteStore;
}

/** A failed lookup is reported and goes back to the parent, never to a blank screen. */
export function openedSlideshowOf(ports: {
  readonly device: RouteStore & Pick<LibraryStore, "getSlideshow">;
  readonly server: RouteStore;
  readonly reportError: (error: unknown) => void;
  readonly leave: () => void;
}): (slideshowId: string) => Promise<OpenedSlideshow> {
  return async (slideshowId) => {
    try {
      const home = await findSlideshowHome(slideshowId, ports.device);
      return { home, store: home === "device" ? ports.device : ports.server };
    } catch (error) {
      ports.reportError(error);
      ports.leave();
      throw error;
    }
  };
}
