import type { DatabaseSync } from "node:sqlite";
import { writeMusicFileSync } from "./music-files-sync";
import type { StoredMusicFile } from "./music-files";

/** The version stamp this step sets. */
export const MUSIC_FILES_STEP_VERSION = 4;

export interface MusicFilesOptions {
  /** Where the hash-named music files go; needed only while a song's bytes are still to move. */
  readonly musicDirectory?: string;
  readonly writeMusicFile?: (directory: string, bytes: Uint8Array) => StoredMusicFile;
}

/** Adds `file_hash` and `size`, moves each song to its file and keeps `bytes` (ADR-0065). */
export function musicFilesStep({
  musicDirectory,
  writeMusicFile = writeMusicFileSync,
}: MusicFilesOptions): (database: DatabaseSync) => void {
  return (database: DatabaseSync) => {
    database.exec(
      "ALTER TABLE music ADD COLUMN file_hash TEXT; ALTER TABLE music ADD COLUMN size INTEGER",
    );
    const ids = database
      .prepare("SELECT id FROM music ORDER BY id")
      .all()
      .map((row) => String(row["id"]));
    if (ids.length > 0 && musicDirectory === undefined) {
      throw new Error("the library holds songs but no music directory was given to move them to");
    }
    const readBytes = database.prepare("SELECT bytes FROM music WHERE id = ?");
    const record = database.prepare("UPDATE music SET file_hash = ?, size = ? WHERE id = ?");
    for (const id of ids) {
      const bytes = readBytes.get(id)?.["bytes"];
      if (!(bytes instanceof Uint8Array)) throw new Error(`music ${id} has no bytes`);
      const stored = writeMusicFile(musicDirectory as string, bytes);
      record.run(stored.hash, stored.size, id);
    }
  };
}
