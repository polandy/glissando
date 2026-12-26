import type { DatabaseSync } from "node:sqlite";
import type { LibraryRepository } from "./library-repository";
import { integer, SHARE_LINK_COLUMNS, shareLinkOf } from "./sqlite-rows";

/** The `LibraryRepository` methods on the `share_links` table (docs/dev/share_link/STORAGE.md). */
type ShareLinkMethods = Pick<
  LibraryRepository,
  "share" | "changeShareExpiry" | "unshare" | "shareOf" | "noteShareOpened" | "opensRecordedSince"
>;

export function sqliteShareLinkMethods(database: DatabaseSync): ShareLinkMethods {
  const insert = database.prepare(
    "INSERT INTO share_links (slideshow_id, token, created_at, expires_at) VALUES (?, ?, ?, ?)",
  );
  const updateExpiry = database.prepare(
    "UPDATE share_links SET expires_at = ? WHERE slideshow_id = ?",
  );
  const remove = database.prepare("DELETE FROM share_links WHERE slideshow_id = ?");
  const find = database.prepare(
    `SELECT ${SHARE_LINK_COLUMNS} FROM share_links WHERE slideshow_id = ?`,
  );
  const updateLastOpened = database.prepare(
    `UPDATE share_links SET last_opened_at = ?
     WHERE slideshow_id = ? AND last_opened_at IS NOT ?`,
  );
  const recordedSince = database.prepare("SELECT recorded_since FROM share_link_opens");
  return {
    share(id, { token, createdAt, expiresAt }) {
      insert.run(id, token, createdAt, expiresAt ?? null);
    },
    changeShareExpiry(id, expiresAt) {
      updateExpiry.run(expiresAt ?? null, id);
    },
    unshare(id) {
      remove.run(id);
    },
    shareOf(id) {
      const row = find.get(id);
      return row === undefined ? undefined : shareLinkOf(row);
    },
    noteShareOpened: (id, day) => Number(updateLastOpened.run(day, id, day).changes) > 0,
    opensRecordedSince: () => integer(recordedSince.get() ?? {}, "recorded_since"),
  };
}
