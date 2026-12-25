import { SvelteSet } from "svelte/reactivity";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import { PictureMissingFromImmichError } from "../../server-library/server-slideshow-store";
import { slideshowDetails } from "../library-views/library-views";
import { browserObjectUrls, ObjectUrls } from "../media/object-urls";
import type { SlideshowDetails } from "../screens/view-models";

/** Loaded once for all pictures, so an undo reuses them; Immich 404s show as dashed tiles. */
export class ScreenThumbnails {
  /** Read reactively. */
  readonly missing = new SvelteSet<string>();
  readonly urls: ObjectUrls;
  #loaded = $state.raw<ReadonlyMap<string, string> | null>(null);

  constructor(load: (pictureId: string) => Promise<Blob>, onError: (error: unknown) => void) {
    this.urls = new ObjectUrls({
      ...browserObjectUrls,
      load,
      onError: (error) => {
        if (error instanceof PictureMissingFromImmichError) this.missing.add(error.pictureId);
        else onError(error);
      },
    });
    this.urls.subscribe((loaded) => (this.#loaded = loaded));
  }

  /** Read reactively: a picture that joins the open screen loads its thumbnail late. */
  get(pictureId: string): string | undefined {
    return this.#loaded?.get(pictureId);
  }

  /** The screen's view of `stored`, a missing picture's tile marked as such. */
  details(stored: StoredSlideshow, locale: string, markedSong: boolean): SlideshowDetails {
    const url = (id: string) => this.get(id) ?? "";
    const shown = slideshowDetails(stored, url, locale, markedSong);
    const pictures = shown.pictures.map((tile) =>
      this.missing.has(tile.id) ? { ...tile, missing: true as const } : tile,
    );
    return { ...shown, pictures };
  }

  missingCount(stored: StoredSlideshow): number {
    return stored.pictures.filter(({ id }) => this.missing.has(id)).length;
  }

  dispose(): void {
    this.urls.dispose();
  }
}
