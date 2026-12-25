import { distinctTitleForCaptureRange, type ExistingSlideshow } from "../../compose";
import type { SlideshowStore } from "../../library/library-store";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import { ServerLibraryUnavailableError } from "../../server-library/server-library-client";

type Listing = Pick<SlideshowStore, "listSlideshows">;

const titlesAndDates = (slideshows: readonly StoredSlideshow[]): readonly ExistingSlideshow[] =>
  slideshows.map(({ title, pictures }) => ({
    title,
    capturedAt: pictures.map((picture) => picture.capturedAt),
  }));

/** An unreachable server is left out; the title is then only distinct on the device. */
export async function existingSlideshowsOf(
  stores: { readonly device: Listing; readonly server: Listing },
  onServer: boolean,
): Promise<readonly ExistingSlideshow[]> {
  const device = titlesAndDates(await stores.device.listSlideshows());
  if (!onServer) return device;
  try {
    return [...device, ...titlesAndDates(await stores.server.listSlideshows())];
  } catch (error) {
    if (error instanceof ServerLibraryUnavailableError) return device;
    throw error;
  }
}

/** The title from the capture dates, distinct from the store's other slideshows. */
export async function automaticTitleAmong(
  store: Listing,
  { id, pictures }: Pick<StoredSlideshow, "id" | "pictures">,
  locale: string,
): Promise<string> {
  const slideshows = await store.listSlideshows();
  return distinctTitleForCaptureRange(
    pictures.map(({ capturedAt }) => capturedAt),
    locale,
    titlesAndDates(slideshows.filter((other) => other.id !== id)),
  );
}
