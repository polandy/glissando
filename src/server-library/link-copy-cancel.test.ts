import { describe, expect, it } from "vitest";
import { publishLinkCopy } from "./link-copy";
import { devicePicture, linkCopyHarness } from "./testing/link-copy-harness";
import { serverSlideshow } from "./testing/server-store-harness";

const SHOW = serverSlideshow({ id: "show", pictures: [devicePicture("p1")] });

describe("publishLinkCopy, cancelled at the last step (share_link/DEVICE_COPY.md)", () => {
  it("leaves the copy unfinished when Cancel comes while the document is replaced", async () => {
    const { ports } = await linkCopyHarness(SHOW);
    const abort = new AbortController();
    const replace = ports.client.replace.bind(ports.client);
    const replaced = Promise.withResolvers<undefined>();
    ports.client.replace = async (...args) => {
      abort.abort();
      await replace(...args);
      replaced.resolve(undefined);
    };

    const outcome = await publishLinkCopy(SHOW, ports, () => {}, abort.signal).then(
      () => "published",
      (error: unknown) => error,
    );

    await replaced.promise;
    expect(outcome).toBe(abort.signal.reason);
    expect(ports.copies.get("show")?.finished).toBe(false);
  });
});
