import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import {
  MUSIC_FILES_STEP_VERSION,
  musicFilesStep,
  type MusicFilesOptions,
} from "./sqlite-music-step";

/** Per connection, outside any step: neither pragma can change inside a transaction. */
export const SQLITE_CONNECTION_SETUP = `
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
`;

/** Takes a database from the version before it to its own; runs inside a transaction. */
export type SchemaStep = (database: DatabaseSync) => void;

/** A database a newer Glissando server wrote; it is left as it was. */
export class NewerSqliteSchemaError extends Error {
  constructor(version: number, newest: number) {
    super(
      `The library database is at schema version ${version}, newer than ${newest}, ` +
        `the newest this server reads; it left the database untouched. Run a newer Glissando server.`,
    );
    this.name = "NewerSqliteSchemaError";
  }
}

/** Version 1's tables, each created when missing: a database from before the stamp holds them. */
const SQLITE_SCHEMA_V1 = `
  CREATE TABLE IF NOT EXISTS slideshows (
    id TEXT PRIMARY KEY,
    revision INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    document TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS music (
    id TEXT PRIMARY KEY,
    content_type TEXT NOT NULL,
    bytes BLOB NOT NULL,
    uploaded_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS music_beats (
    music_id TEXT PRIMARY KEY,
    beats TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS music_loudness (
    music_id TEXT PRIMARY KEY,
    loudness TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS share_links (
    slideshow_id TEXT PRIMARY KEY REFERENCES slideshows (id) ON DELETE CASCADE,
    token TEXT NOT NULL UNIQUE,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS picture_focus (
    asset_id TEXT PRIMARY KEY,
    detector INTEGER NOT NULL,
    focus TEXT NOT NULL,
    found_at INTEGER NOT NULL
  );
  -- Every musicId the playlist's songs name (ADR-0023).
  CREATE VIEW IF NOT EXISTS document_music_ids AS
    SELECT json_extract(je.value, '$.musicId') AS music_id
    FROM slideshows, json_each(slideshows.document, '$.slideshow.songs') AS je;
  -- Every immichAssetId a slideshow's pictures name (ADR-0041).
  CREATE VIEW IF NOT EXISTS document_picture_asset_ids AS
    SELECT json_extract(je.value, '$.immichAssetId') AS asset_id
    FROM slideshows, json_each(slideshows.document, '$.slideshow.pictures') AS je;
`;

/** An empty owner per stored item; nothing reads it yet (ADR-0063). */
const SQLITE_SCHEMA_V2 = `
  ALTER TABLE slideshows ADD COLUMN owner TEXT;
  ALTER TABLE music ADD COLUMN owner TEXT;
  ALTER TABLE share_links ADD COLUMN owner TEXT;
`;

/** When a share link stops working, in ms; empty for a link that never does. */
const SQLITE_SCHEMA_V3 = `
  ALTER TABLE share_links ADD COLUMN expires_at INTEGER;
`;

/** The picture files a slideshow keeps for a link, under `<data>/pictures/` (ADR-0070). */
const SQLITE_SCHEMA_V6 = `
  CREATE TABLE pictures (
    slideshow_id TEXT NOT NULL REFERENCES slideshows (id) ON DELETE CASCADE,
    sha256 TEXT NOT NULL,
    bytes INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (slideshow_id, sha256)
  );
`;

/** What a stored slideshow is; every row from before is a slideshow (`slideshow-kind.ts`). */
const SQLITE_SCHEMA_V7 = `
  ALTER TABLE slideshows ADD COLUMN kind TEXT NOT NULL DEFAULT 'slideshow';
`;

/** The UTC day each link was last opened, empty until one is noted, and since when they are noted. */
const SQLITE_SCHEMA_V8 = `
  ALTER TABLE share_links ADD COLUMN last_opened_at INTEGER;
  CREATE TABLE share_link_opens (recorded_since INTEGER NOT NULL);
`;

export interface LastOpenedOptions {
  /** Milliseconds since the epoch; the real clock unless given. */
  readonly now?: () => number;
}

function lastOpenedStep({ now = Date.now }: LastOpenedOptions): SchemaStep {
  return (database) => {
    database.exec(SQLITE_SCHEMA_V8);
    database.prepare("INSERT INTO share_link_opens (recorded_since) VALUES (?)").run(now());
  };
}

/** The version stamp the bytes-dropping step sets. */
const DROP_BYTES_STEP_VERSION = 5;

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
function dropBytesStep({ musicDirectory }: DropBytesOptions): (database: DatabaseSync) => void {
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

/** What the steps need from outside: where music files and the backup go, and the time. */
export interface SqliteMigrationOptions
  extends MusicFilesOptions, DropBytesOptions, LastOpenedOptions {
  /** The `<db>.pre-v4` copy made before the music step; the `.pre-v5` one before the drop sits beside it. */
  readonly backupPath?: string;
}

/** Step n + 1 takes version n to n + 1 and never drops stored data (ADR-0059). */
export function sqliteSteps(options: SqliteMigrationOptions = {}): readonly SchemaStep[] {
  return [
    (database) => database.exec(SQLITE_SCHEMA_V1),
    (database) => database.exec(SQLITE_SCHEMA_V2),
    (database) => database.exec(SQLITE_SCHEMA_V3),
    musicFilesStep(options),
    dropBytesStep(options),
    (database) => database.exec(SQLITE_SCHEMA_V6),
    (database) => database.exec(SQLITE_SCHEMA_V7),
    lastOpenedStep(options),
  ];
}

/** The tables' shape version, kept in `PRAGMA user_version`. */
export const SQLITE_SCHEMA_VERSION = sqliteSteps().length;

const MUSIC_STEP_BACKUP_SUFFIX = ".pre-v4";
const DROP_BYTES_BACKUP_SUFFIX = ".pre-v5";

function dropBytesBackupPath(musicStepBackupPath: string | undefined): string | undefined {
  if (musicStepBackupPath === undefined) return undefined;
  if (!musicStepBackupPath.endsWith(MUSIC_STEP_BACKUP_SUFFIX)) {
    throw new Error(
      `the backup path ${musicStepBackupPath} must end in ${MUSIC_STEP_BACKUP_SUFFIX}`,
    );
  }
  return musicStepBackupPath.slice(0, -MUSIC_STEP_BACKUP_SUFFIX.length) + DROP_BYTES_BACKUP_SUFFIX;
}

/** Runs outside the step's transaction, as `VACUUM INTO` cannot run inside one. */
export function backupBeforeSteps(
  options: SqliteMigrationOptions,
): (database: DatabaseSync, stepVersion: number) => void {
  const backups = new Map([
    [MUSIC_FILES_STEP_VERSION, options.backupPath],
    [DROP_BYTES_STEP_VERSION, dropBytesBackupPath(options.backupPath)],
  ]);
  return (database, stepVersion) => {
    const backupPath = backups.get(stepVersion);
    if (backupPath === undefined || existsSync(backupPath)) return;
    database.prepare("VACUUM INTO ?").run(backupPath);
  };
}

/** Gives the dropped column's pages back to the file; `VACUUM` cannot run inside a transaction. */
export function vacuumAfterDropBytes(database: DatabaseSync, stepVersion: number): void {
  if (stepVersion === DROP_BYTES_STEP_VERSION) database.exec("VACUUM");
}

/** Runs the steps after the database's version, each with its stamp in one transaction. */
export function migrateSqliteSchema(
  database: DatabaseSync,
  steps: readonly SchemaStep[] = sqliteSteps(),
  beforeStep: (database: DatabaseSync, stepVersion: number) => void = () => undefined,
  afterStep: (database: DatabaseSync, stepVersion: number) => void = () => undefined,
): void {
  const version = Number(database.prepare("PRAGMA user_version").get()?.user_version);
  if (version > steps.length) {
    throw new NewerSqliteSchemaError(version, steps.length);
  }
  steps.slice(version).forEach((step, index) => {
    beforeStep(database, version + index + 1);
    database.exec("BEGIN");
    try {
      step(database);
      database.exec(`PRAGMA user_version = ${version + index + 1}`);
      database.exec("COMMIT");
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
    afterStep(database, version + index + 1);
  });
}
