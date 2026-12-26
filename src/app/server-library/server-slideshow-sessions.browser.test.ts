import { describe, expect, it } from "vitest";
import { MemoryLibraryStore } from "../../library/testing/memory-store";
import { HttpLinkCopyClient } from "../../server-library/http-link-copy-client";
import { createStorageLinkCopies } from "../../server-library/link-copies";
import { FakeScheduler } from "../../ui-kit/testing/fake-scheduler";
import { Navigator } from "../navigation/navigator";
import { FakeShareLinkApi } from "../share-link/testing/fake-share-link-api";
import { FakeHistory } from "../testing/fake-history";
import { createMemoryStorage } from "../testing/memory-storage";
import { serverSlideshowSessions } from "./server-slideshow-sessions";

const NO_CONTENT = 204;
const unused = () => Promise.reject(new Error("not used by the start sweep"));

describe("serverSlideshowSessions, as the app starts (share_link/DEVICE_COPY.md, Removal)", () => {
  it("deletes the copy of a slideshow this device no longer has, and forgets it", async () => {
    const copies = createStorageLinkCopies(createMemoryStorage(), () => undefined);
    copies.set("gone", { copyId: "copy-9", madeAt: "2026-10-11T09:30:00.000Z", finished: true });
    const forgotten = Promise.withResolvers<string>();
    const tracked = {
      ...copies,
      remove: (slideshowId: string) => (copies.remove(slideshowId), forgotten.resolve(slideshowId)),
    };
    const deleted = Promise.withResolvers<string>();
    const fetch: typeof globalThis.fetch = (input, init) => {
      const request = new Request(input, init);
      if (request.method === "DELETE") deleted.resolve(new URL(request.url).pathname);
      return Promise.resolve(new Response(null, { status: NO_CONTENT }));
    };
    const deviceStore = new MemoryLibraryStore();
    const errors: unknown[] = [];

    serverSlideshowSessions(window, {
      shareApi: new FakeShareLinkApi("gone", null),
      slideshows: { listSlideshows: () => Promise.resolve([]) },
      deviceSlideshows: deviceStore,
      linkCopy: {
        client: new HttpLinkCopyClient({ appUrl: "https://glissando.example/", fetch }),
        music: { uploadMusic: unused },
        scaler: { scale: unused },
        hash: unused,
        store: deviceStore,
        copies: tracked,
        now: () => new Date(),
      },
      scheduler: new FakeScheduler(),
      navigator: new Navigator(new FakeHistory()),
      onTurnedOff: () => {},
      onError: (error) => errors.push(error),
      log: (error) => errors.push(error),
    });

    expect(await deleted.promise).toBe("/api/library/slideshows/copy-9");
    expect(await forgotten.promise).toBe("gone");
    expect(copies.get("gone")).toBeUndefined();
    expect(errors).toEqual([]);
  });
});
