import type { DatabaseSync } from "node:sqlite";

/** One consistent copy of the live database in a new file; fails when `target` exists. */
export function backupDatabase(database: DatabaseSync, target: string): void {
  database.prepare("VACUUM INTO ?").run(target);
}
