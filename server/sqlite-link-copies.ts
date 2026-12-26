import type { DatabaseSync } from "node:sqlite";
import { SLIDESHOW_KIND } from "../src/server-library/slideshow-kind";
import type { LibraryRepository } from "./library-repository";
import { documentOf, integer, SHARE_LINK_COLUMNS, shareLinkOf, text } from "./sqlite-rows";

/** The `LibraryRepository` queries on link copies (ADR-0070); `log` reports an unreadable copy. */
export function sqliteLinkCopyMethods(
  database: DatabaseSync,
  log: (line: string) => void,
): Pick<LibraryRepository, "outdatedLinkCopies" | "linkCopiesWithLink"> {
  const outdated = database.prepare(
    `SELECT slideshows.id AS id FROM slideshows
     LEFT JOIN share_links ON share_links.slideshow_id = slideshows.id
     WHERE slideshows.kind = ?
       AND ((share_links.slideshow_id IS NULL AND slideshows.created_at < ?)
         OR share_links.expires_at < ?)
     ORDER BY slideshows.created_at, slideshows.id`,
  );
  const withLink = database.prepare(
    `SELECT slideshows.id, slideshows.document, ${SHARE_LINK_COLUMNS},
       COALESCE(SUM(pictures.bytes), 0) AS picture_bytes
     FROM slideshows
     JOIN share_links ON share_links.slideshow_id = slideshows.id
     LEFT JOIN pictures ON pictures.slideshow_id = slideshows.id
     WHERE slideshows.kind = ?
     GROUP BY slideshows.id
     ORDER BY share_links.created_at DESC, share_links.rowid DESC`,
  );
  return {
    outdatedLinkCopies: ({ createdBefore, expiredBefore }) =>
      outdated
        .all(SLIDESHOW_KIND.linkCopy, createdBefore, expiredBefore)
        .map((row) => String(row["id"])),
    linkCopiesWithLink: () =>
      withLink.all(SLIDESHOW_KIND.linkCopy).flatMap((row) => {
        try {
          return [
            {
              id: text(row, "id"),
              document: documentOf(row, SLIDESHOW_KIND.linkCopy),
              pictureBytes: integer(row, "picture_bytes"),
              share: shareLinkOf(row),
            },
          ];
        } catch (error) {
          const reason = error instanceof Error ? error.message : String(error);
          log(`link copy ${String(row["id"])} left out of the list: ${reason}`);
          return [];
        }
      }),
  };
}
