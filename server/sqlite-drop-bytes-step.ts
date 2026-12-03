import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";

/** The version stamp this step sets. */
export const DROP_BYTES_STEP_VERSION = 5;

export interface DropBytesOptions {
  /** Where the hash-named music files are; needed only while a song row is still to verify. */
  readonly musicDirectory?: string;
}

/** What is wrong with a row's file, or undefined when it holds the stored size and hash. */
function fileProblem(directory: string, row: Record<string, unknown>): string | undefined {
  const { file_hash: hash, size } = row;
  if (typeof hash !== "string" || typeof size !== "number") return "has no file_hash or size";
  const path = join(directory, hash);
  let actualSize: number;
  try {
    actualSize = statSync(path).size;
  } catch {
    return `has no file ${path}`;
  }
  if (actualSize !== size) return `file ${path} is ${actualSize} bytes, expected ${size}`;
  const actualHash = createHash("sha256").update(readFileSync(path)).digest("hex");
  return actualHash === hash ? undefined : `file ${path} hashes to ${actualHash}`;
}

/** Drops `music.bytes` once every row's file holds its stored size and hash (ADR-0065). */
export function dropBytesStep({
  musicDirectory,
}: DropBytesOptions): (database: DatabaseSync) => void {
  return (database) => {
    const rows = database.prepare("SELECT id, file_hash, size FROM music ORDER BY id").all();
    if (rows.length > 0 && musicDirectory === undefined) {
      throw new Error("the library holds songs but no music directory was given to verify them");
    }
    for (const row of rows) {
      const problem = fileProblem(musicDirectory as string, row);
      if (problem !== undefined) {
        throw new Error(`music ${String(row["id"])} ${problem}; the bytes column is kept`);
      }
    }
    database.exec("ALTER TABLE music DROP COLUMN bytes");
  };
}
