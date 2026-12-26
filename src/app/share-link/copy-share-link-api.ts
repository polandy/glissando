import type { LinkCopies } from "../../server-library/link-copies";
import { ServerLibraryNotFoundError } from "../../server-library/server-library-client";
import type { ShareLinkApi } from "./share-link-session";

/** A device slideshow's link API: each call goes to its remembered, finished link copy. */
export function copyShareLinkApi(api: ShareLinkApi, copies: LinkCopies): ShareLinkApi {
  const copyOf = (slideshowId: string): string => {
    const entry = copies.get(slideshowId);
    if (entry?.finished !== true) {
      throw new Error(`slideshow "${slideshowId}" has no finished link copy to share`);
    }
    return entry.copyId;
  };
  return {
    async shareOf(slideshowId) {
      const entry = copies.get(slideshowId);
      if (entry?.finished !== true) return null;
      try {
        return await api.shareOf(entry.copyId);
      } catch (error) {
        if (!(error instanceof ServerLibraryNotFoundError)) throw error;
        copies.remove(slideshowId);
        return null;
      }
    },
    share: (slideshowId, expiresInSeconds) => api.share(copyOf(slideshowId), expiresInSeconds),
    changeExpiry: (slideshowId, expiresInSeconds) =>
      api.changeExpiry(copyOf(slideshowId), expiresInSeconds),
    async unshare(slideshowId) {
      await api.unshare(copyOf(slideshowId));
      copies.remove(slideshowId);
    },
  };
}
