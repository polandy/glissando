import { jpeg, sha256 } from "../../../server/testing/link-copy";
import { createMemoryStorage } from "../../app/testing/memory-storage";
import type { StoredPicture, StoredSlideshow } from "../../library/stored-slideshow";
import { MemoryLibraryStore } from "../../library/testing/memory-store";
import { HttpLinkCopyClient } from "../http-link-copy-client";
import { HttpServerLibraryClient } from "../http-server-library-client";
import { createStorageLinkCopies } from "../link-copies";
import type { LinkCopyPorts } from "../link-copy";
import type { ServerDocument } from "../server-document";
import { libraryServiceFetch } from "./library-service-fetch";
import { linkedPicture } from "./server-store-harness";

/** A picture of this device, by default small enough to go up as it is. */
export function devicePicture(id: string, more: Partial<StoredPicture> = {}): StoredPicture {
  const { capturedAt, colours } = linkedPicture(id);
  return { id, capturedAt, colours, fileName: `${id}.jpg`, width: 1600, height: 900, ...more };
}

/** `publishLinkCopy`'s ports on the real library service in-process and a device in memory. */
export async function linkCopyHarness({ pictures, songs }: StoredSlideshow) {
  const { service, control, fetch } = libraryServiceFetch();
  const store = new MemoryLibraryStore();
  for (const [index, { id }] of pictures.entries()) {
    const display = new Blob([jpeg(index + 1)]);
    await store.putPicture(id, { display, thumbnail: display });
  }
  for (const { id } of songs) await store.putMusic(id, new Blob(["tune"]));

  /** Answers a picture upload in the service's place. */
  const pictureUploads: { answer: (() => Response) | null } = { answer: null };
  const interceptingFetch: typeof globalThis.fetch = async (input, init) => {
    const { method, url } = new Request(input, init);
    const isPicture = method === "PUT" && url.includes("/pictures/");
    return (isPicture && pictureUploads.answer?.()) || fetch(input, init);
  };
  const api = { appUrl: "https://glissando.example/", fetch: interceptingFetch };
  const ports: LinkCopyPorts = {
    client: new HttpLinkCopyClient(api),
    music: new HttpServerLibraryClient(api),
    // Marks the picture with its size, behind the bytes that make it a JPEG.
    scaler: {
      scale: async (picture, { width, height }, quality) =>
        new Blob([await picture.arrayBuffer(), `${width}x${height}@${quality}`]),
    },
    hash: async (picture) => sha256(new Uint8Array(await picture.arrayBuffer())),
    store,
    copies: createStorageLinkCopies(createMemoryStorage(), () => undefined),
    now: () => new Date(service.now()),
  };
  return {
    service,
    api,
    store,
    control,
    pictureUploads,
    ports,
    /** The requests served since the last call, with the copy's id and the hashes cut out. */
    requests: () =>
      service.logged
        .splice(0)
        .map((line) => line.replace(/[0-9a-f]{64}/, "<sha256>").replace(/[0-9a-f-]{36}/, "<id>")),
    documentOf(copyId: string): ServerDocument["slideshow"] {
      const { json } = service.send("GET", `/api/library/slideshows/${copyId}`);
      return (json["document"] as ServerDocument).slideshow;
    },
  };
}
