import type { ImmichUnavailableKind } from "../../immich/immich-client";
import type { StoredPicture, StoredSlideshow } from "../../library/stored-slideshow";
import { serverDocumentFor } from "../server-document";
import { ServerSlideshowStore } from "../server-slideshow-store";
import { decodeAsText, FakeImmichMedia } from "./fake-immich-media";
import { libraryServiceFetch } from "./library-service-fetch";

export function linkedPicture(assetId: string): StoredPicture {
  return {
    id: assetId,
    capturedAt: "2025-07-01T10:00:00Z",
    width: 3240,
    height: 2160,
    fileName: `${assetId}.jpg`,
    immichAssetId: assetId,
    colours: { veil: "#404040", accent: "#C0C0C0" },
  };
}

/** A server slideshow as the app keeps it; its id is replaced by the server's on `seed`. */
export function serverSlideshow(overrides: Partial<StoredSlideshow> = {}): StoredSlideshow {
  return {
    id: "unsaved",
    title: "July 2025",
    createdAt: "2025-07-02T08:00:00Z",
    pictures: [linkedPicture("asset-1")],
    songs: [],
    secondsPerPicture: 5,
    ...overrides,
  };
}

/** A `ServerSlideshowStore` on the real library service in-process and a fake Immich. */
export function serverStoreHarness() {
  const server = libraryServiceFetch();
  const immich = new FakeImmichMedia();
  const reported: ImmichUnavailableKind[] = [];
  const logged: unknown[] = [];
  const store = new ServerSlideshowStore({
    client: server.client,
    immich,
    decode: decodeAsText,
    reportUnavailable: (kind) => reported.push(kind),
    log: (error) => logged.push(error),
  });
  return {
    ...server,
    immich,
    reported,
    logged,
    store,
    /** Creates `slideshow` on the server, as another device might; answers it with its id and revision. */
    async seed(slideshow: StoredSlideshow = serverSlideshow()): Promise<StoredSlideshow> {
      const { id, revision } = await server.client.createSlideshow(serverDocumentFor(slideshow));
      return { ...slideshow, id, revision };
    },
    /** Another device saves `slideshow` over the server's revision 1 of it. */
    async editElsewhere(slideshow: StoredSlideshow): Promise<void> {
      await server.client.replaceSlideshow(slideshow.id, 1, serverDocumentFor(slideshow));
    },
    /** The slideshow's seconds per picture on the server right now. */
    async secondsPerPictureOnServer(id: string): Promise<number> {
      return (await server.client.getSlideshow(id)).document.slideshow.secondsPerPicture;
    },
    /** The slideshow's title on the server right now. */
    async titleOnServer(id: string): Promise<string> {
      return (await server.client.getSlideshow(id)).document.slideshow.title;
    },
  };
}
