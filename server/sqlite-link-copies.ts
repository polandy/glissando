import type { DatabaseSync } from "node:sqlite";
import { SLIDESHOW_KIND } from "../src/server-library/slideshow-kind";
import type { LibraryRepository } from "./library-repository";

/** The `LibraryRepository` query the clean-up of link copies reads (ADR-0070). */
export function sqliteLinkCopyMethods(
  database: DatabaseSync,
): Pick<LibraryRepository, "outdatedLinkCopies"> {
  const outdated = database.prepare(
    `SELECT slideshows.id AS id FROM slideshows
     LEFT JOIN share_links ON share_links.slideshow_id = slideshows.id
     WHERE slideshows.kind = ?
       AND ((share_links.slideshow_id IS NULL AND slideshows.created_at < ?)
         OR share_links.expires_at < ?)
     ORDER BY slideshows.created_at, slideshows.id`,
  );
  return {
    outdatedLinkCopies: ({ createdBefore, expiredBefore }) =>
      outdated
        .all(SLIDESHOW_KIND.linkCopy, createdBefore, expiredBefore)
        .map((row) => String(row["id"])),
  };
}
