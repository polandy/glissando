import type { HttpLinkCopyClient } from "./http-link-copy-client";
import type { LinkCopies } from "./link-copies";

export interface LinkCopyRemovalPorts {
  readonly client: Pick<HttpLinkCopyClient, "remove">;
  readonly copies: LinkCopies;
  /** Whether this device still stores the slideshow. */
  isStored(slideshowId: string): Promise<boolean>;
  log(error: unknown): void;
}

/**
 * Deletes a deleted device slideshow's copy, and its link with it (share_link/DEVICE_COPY.md).
 * A silent server keeps the entry, so `removeLeftLinkCopies` deletes the copy later.
 */
export async function removeLinkCopy(
  slideshowId: string,
  ports: LinkCopyRemovalPorts,
): Promise<void> {
  const entry = ports.copies.get(slideshowId);
  if (entry === undefined) return;
  try {
    await ports.client.remove(entry.copyId);
  } catch (error) {
    ports.log(error);
    return;
  }
  ports.copies.remove(slideshowId);
}

/** Deletes the copies whose slideshows this device no longer has, as the app starts. */
export async function removeLeftLinkCopies(ports: LinkCopyRemovalPorts): Promise<void> {
  for (const slideshowId of ports.copies.slideshowIds()) {
    if (!(await ports.isStored(slideshowId))) await removeLinkCopy(slideshowId, ports);
  }
}
