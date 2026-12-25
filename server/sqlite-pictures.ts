import type { DatabaseSync, SQLOutputValue } from "node:sqlite";
import type { LibraryRepository, PictureRecord } from "./library-repository";

/** The `LibraryRepository` methods on the `pictures` table (schema version 6). */
type PictureMethods = Pick<
  LibraryRepository,
  "listPictures" | "findPicture" | "insertPicture" | "deletePicture" | "pictureBytesOf"
>;

const PICTURE_COLUMNS = "slideshow_id, sha256, bytes, created_at";
const COLUMN = { bytes: "bytes", createdAt: "created_at", sum: "picture_bytes" } as const;

export function sqlitePictureMethods(database: DatabaseSync): PictureMethods {
  const list = database.prepare(
    `SELECT ${PICTURE_COLUMNS} FROM pictures WHERE slideshow_id = ? ORDER BY sha256`,
  );
  const find = database.prepare(
    `SELECT ${PICTURE_COLUMNS} FROM pictures WHERE slideshow_id = ? AND sha256 = ?`,
  );
  const insert = database.prepare(`INSERT INTO pictures (${PICTURE_COLUMNS}) VALUES (?, ?, ?, ?)`);
  const remove = database.prepare("DELETE FROM pictures WHERE slideshow_id = ? AND sha256 = ?");
  const total = database.prepare(
    `SELECT COALESCE(SUM(bytes), 0) AS ${COLUMN.sum} FROM pictures WHERE slideshow_id = ?`,
  );
  return {
    listPictures: (slideshowId) => list.all(slideshowId).map(pictureOf),
    findPicture(slideshowId, sha256) {
      const row = find.get(slideshowId, sha256);
      return row === undefined ? undefined : pictureOf(row);
    },
    insertPicture({ slideshowId, sha256, bytes, createdAt }) {
      insert.run(slideshowId, sha256, bytes, createdAt);
    },
    deletePicture(slideshowId, sha256) {
      remove.run(slideshowId, sha256);
    },
    pictureBytesOf: (slideshowId) => whole(total.get(slideshowId)?.[COLUMN.sum], COLUMN.sum),
  };
}

function pictureOf(row: Record<string, SQLOutputValue>): PictureRecord {
  const { slideshow_id: slideshowId, sha256 } = row;
  if (typeof slideshowId !== "string" || typeof sha256 !== "string") {
    throw new Error(`database row pictures holds ${String(slideshowId)}, ${String(sha256)}`);
  }
  return {
    slideshowId,
    sha256,
    bytes: whole(row[COLUMN.bytes], COLUMN.bytes),
    createdAt: whole(row[COLUMN.createdAt], COLUMN.createdAt),
  };
}

function whole(value: SQLOutputValue | undefined, column: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) {
    throw new Error(`database column ${column} holds ${String(value)}, not a whole number`);
  }
  return value;
}
