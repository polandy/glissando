import type { ServerDocument } from "../src/server-library/server-document";
import { HTTP_STATUS, jsonResponse, type LibraryResponse } from "./library-http";
import type { LibraryRepository, LinkCopyWithLink, ShareLink } from "./library-repository";
import { EXPIRED_LINK_GRACE_MS } from "./link-copy-cleanup";
import { isoOrNull, shareLinkJson } from "./share-link-json";

const NEVER_STORED = { "cache-control": "no-store" } as const;

/** The private route `/api/library/link-copies` (docs/dev/share_link/LINK_LIST.md). */
export function linkCopyRoutes(repository: LibraryRepository) {
  return {
    list: (): LibraryResponse =>
      jsonResponse(
        HTTP_STATUS.ok,
        {
          opensRecordedSince: new Date(repository.opensRecordedSince()).toISOString(),
          linkCopies: repository.linkCopiesWithLink().map(asListed),
        },
        NEVER_STORED,
      ),
  };
}

const asListed = ({ id, document, pictureBytes, share }: LinkCopyWithLink) => ({
  id,
  title: document.slideshow.title,
  pictureCount: document.slideshow.pictures.length,
  pictureBytes,
  firstPicture: firstPictureOf(document),
  share: {
    ...shareLinkJson(share),
    lastOpenedAt: isoOrNull(share.lastOpenedDay),
    removedAt: isoOrNull(removedAt(share)),
  },
});

const firstPictureOf = ({ slideshow }: ServerDocument): string | null =>
  slideshow.pictures[0]?.storedPicture?.sha256 ?? null;

/** From when on the clean-up deletes the copy, unless its link gets a new end. */
const removedAt = ({ expiresAt }: ShareLink): number | undefined =>
  expiresAt === undefined ? undefined : expiresAt + EXPIRED_LINK_GRACE_MS;
