import type { Page } from "@playwright/test";
import { SERVER_DOCUMENT_FORMAT_VERSION } from "../../src/server-library/server-document";
import { fakeGlissandoServer, LIBRARY_PAGE } from "./fake-glissando-server";
import { pictureTakenOn } from "./media";

/** A fake Glissando server holding one slideshow titled `title`; call before the app loads it. */
export async function seedServerSlideshow(page: Page, title: string) {
  let jpeg: Uint8Array | null = null;
  const server = await fakeGlissandoServer(page, () => {
    if (jpeg === null) throw new Error("a photo was asked for before the case made one");
    return jpeg;
  });
  server.slideshows.push({
    id: "server-show",
    revision: 1,
    share: null,
    focus: new Map(),
    document: {
      format: "glissando-server",
      formatVersion: SERVER_DOCUMENT_FORMAT_VERSION,
      slideshow: {
        title,
        createdAt: "2025-07-01T10:00:00Z",
        secondsPerPicture: 4,
        songs: [],
        pictures: LIBRARY_PAGE.assets.items.map((asset) => ({
          capturedAt: "2025-07-01T10:00:00.000Z",
          width: 2048,
          height: 1365,
          fileName: asset.originalFileName,
          immichAssetId: asset.id,
          colours: { veil: "#404040", accent: "#C0C0C0" },
        })),
      },
    },
  });
  jpeg = (await pictureTakenOn(page, "photo.jpg", "2019-07-02", "#4db6ac")).buffer;
  return server;
}
