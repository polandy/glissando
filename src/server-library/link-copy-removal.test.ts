import { describe, expect, it } from "vitest";
import { HttpLinkCopyClient } from "./http-link-copy-client";
import { HttpShareLinkClient } from "./http-share-link-client";
import { publishLinkCopy } from "./link-copy";
import {
  removeLeftLinkCopies,
  removeLinkCopy,
  type LinkCopyRemovalPorts,
} from "./link-copy-removal";
import { devicePicture, linkCopyHarness } from "./testing/link-copy-harness";
import { serverSlideshow } from "./testing/server-store-harness";

const SHOW = serverSlideshow({ id: "show", pictures: [devicePicture("p1")] });

/** A device slideshow with a copy and its link on the real library service in-process. */
async function linkedCopy() {
  const harness = await linkCopyHarness(SHOW);
  const { copyId } = await publishLinkCopy(SHOW, harness.ports, () => {});
  await new HttpShareLinkClient(harness.api).share(copyId, null);
  const logged: unknown[] = [];
  const stored = new Set<string>();
  const ports: LinkCopyRemovalPorts = {
    client: new HttpLinkCopyClient(harness.api),
    copies: harness.ports.copies,
    isStored: (slideshowId) => Promise.resolve(stored.has(slideshowId)),
    log: (error) => logged.push(error),
  };
  const copyStatus = () => harness.service.send("GET", `/api/library/slideshows/${copyId}`).status;
  return { ...harness, ports, logged, stored, copyStatus };
}

describe("The copy of a deleted device slideshow (share_link/DEVICE_COPY.md)", () => {
  it("is deleted on the server with its link, and forgotten", async () => {
    const { ports, copyStatus, logged } = await linkedCopy();

    await removeLinkCopy("show", ports);

    expect(copyStatus()).toBe(404);
    expect(ports.copies.get("show")).toBeUndefined();
    expect(logged).toEqual([]);
  });

  it("stays remembered while the server is silent, and goes at the next start", async () => {
    const { ports, copyStatus, logged, control } = await linkedCopy();

    control.down = true;
    await removeLinkCopy("show", ports);
    expect(ports.copies.get("show")?.finished).toBe(true);
    expect(logged).toHaveLength(1);

    control.down = false;
    await removeLeftLinkCopies(ports);
    expect(copyStatus()).toBe(404);
    expect(ports.copies.get("show")).toBeUndefined();
  });

  it("counts a copy the server has already deleted as removed", async () => {
    const { ports, api, logged } = await linkedCopy();
    const copyId = ports.copies.get("show")?.copyId ?? "";
    await api.fetch(new URL(`api/library/slideshows/${copyId}`, api.appUrl), { method: "DELETE" });

    await removeLinkCopy("show", ports);

    expect(ports.copies.get("show")).toBeUndefined();
    expect(logged).toEqual([]);
  });

  it("leaves the copy of a slideshow this device still has at the start", async () => {
    const { ports, copyStatus, stored } = await linkedCopy();
    stored.add("show");

    await removeLeftLinkCopies(ports);

    expect(copyStatus()).toBe(200);
    expect(ports.copies.get("show")?.finished).toBe(true);
  });
});
