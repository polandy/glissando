import type { SQLOutputValue } from "node:sqlite";
import { readServerDocument, type ServerDocument } from "../src/server-library/server-document";
import { readSlideshowKind, type SlideshowKind } from "../src/server-library/slideshow-kind";
import type { ShareLink, SlideshowRecord } from "./library-repository";

/** A row as SQLite answers it; every reader here fails loud on a value of the wrong type. */
export type Row = Record<string, SQLOutputValue>;

const COLUMN = {
  revision: "revision",
  document: "document",
  token: "token",
  createdAt: "created_at",
  expiresAt: "expires_at",
  lastOpenedAt: "last_opened_at",
} as const;

export function slideshowOf(row: Row): SlideshowRecord {
  const kind = readSlideshowKind(row["kind"]);
  return {
    id: text(row, "id"),
    revision: integer(row, COLUMN.revision),
    createdAt: integer(row, COLUMN.createdAt),
    kind,
    document: documentOf(row, kind),
  };
}

/** What the database holds was validated on the way in; reading it again fails loud on damage. */
export function documentOf(row: Row, kind: SlideshowKind): ServerDocument {
  return readServerDocument(JSON.parse(text(row, COLUMN.document)), kind);
}

/** The columns of `share_links` that `shareLinkOf` reads. */
export const SHARE_LINK_COLUMNS =
  "share_links.token, share_links.created_at, share_links.expires_at, share_links.last_opened_at";

export function shareLinkOf(row: Row): ShareLink {
  return {
    token: text(row, COLUMN.token),
    createdAt: integer(row, COLUMN.createdAt),
    ...(row[COLUMN.expiresAt] !== null && { expiresAt: integer(row, COLUMN.expiresAt) }),
    ...(row[COLUMN.lastOpenedAt] !== null && { lastOpenedDay: integer(row, COLUMN.lastOpenedAt) }),
  };
}

export function text(row: Row, column: string): string {
  const value = row[column];
  if (typeof value !== "string") {
    throw new Error(`database column ${column} holds ${String(value)}, not text`);
  }
  return value;
}

export function integer(row: Row, column: string): number {
  const value = row[column];
  if (typeof value !== "number" || !Number.isSafeInteger(value)) {
    throw new Error(`database column ${column} holds ${String(value)}, not a whole number`);
  }
  return value;
}
