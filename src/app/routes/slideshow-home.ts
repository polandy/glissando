import type { LibraryStore, SlideshowStore } from "../../library/library-store";
import { SlideshowNotFoundError } from "../../library/library-store";
import type { SlideshowHome } from "./slideshow-storage";

/** The store the slideshow route reads and edits through, of either home. */
export type RouteStore = SlideshowStore &
  Pick<
    LibraryStore,
    "claimMedia" | "releaseClaim" | "mediaBytes" | "musicBeats" | "musicLoudness" | "videoBlob"
  >;

/** The device is asked first, as it answers offline; an unknown one is taken for the server's. */
export async function findSlideshowHome(
  slideshowId: string,
  device: Pick<LibraryStore, "getSlideshow">,
): Promise<SlideshowHome> {
  try {
    await device.getSlideshow(slideshowId);
    return "device";
  } catch (error) {
    if (error instanceof SlideshowNotFoundError) return "server";
    throw error;
  }
}

/** The server keeps no media to spare from clean-up, and its sizes are unknown beforehand. */
export function serverRouteStore(
  server: SlideshowStore & Pick<LibraryStore, "musicBeats" | "musicLoudness">,
): RouteStore {
  return {
    listSlideshows: () => server.listSlideshows(),
    getSlideshow: (id) => server.getSlideshow(id),
    updateSlideshow: (slideshow) => server.updateSlideshow(slideshow),
    updateSlideshowWith: (id, edit) => server.updateSlideshowWith(id, edit),
    deleteSlideshow: (id) => server.deleteSlideshow(id),
    pictureBlob: (id, signal) => server.pictureBlob(id, signal),
    playbackPictureBlob: (id, signal) => server.playbackPictureBlob(id, signal),
    thumbnailBlob: (id) => server.thumbnailBlob(id),
    musicBlob: (id) => server.musicBlob(id),
    videoBlob: () => Promise.reject(new Error("a server slideshow has no video clips")),
    pictureFocus: (ids) => server.pictureFocus(ids),
    putPictureFocus: (id, focus) => server.putPictureFocus(id, focus),
    claimMedia: () => Promise.resolve(),
    releaseClaim: () => Promise.resolve(),
    musicBeats: (id) => server.musicBeats(id),
    musicLoudness: (id) => server.musicLoudness(id),
    mediaBytes: () =>
      Promise.reject(new Error("a server slideshow's size is not measured before downloading")),
  };
}
