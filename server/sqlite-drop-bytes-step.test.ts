import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openSqliteRepository } from "./sqlite-repository";
import {
  backupBeforeSteps,
  migrateSqliteSchema,
  SQLITE_SCHEMA_VERSION,
  sqliteSteps,
  vacuumAfterDropBytes,
} from "./sqlite-schema";

const DROP_STEP_VERSION = 5;
const SONGS = [
  { id: "song-a", bytes: new Uint8Array([1, 2, 3]) },
  { id: "song-b", bytes: new Uint8Array([4, 5, 6, 7]) },
];
const ignoreLog = () => undefined;

describe("SQLite step 5: drop the bytes column and vacuum", () => {
  let directory: string;
  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), "glissando-drop-bytes-"));
  });
  afterEach(() => rmSync(directory, { recursive: true, force: true }));

  const musicDirectory = () => join(directory, "music");
  const backupPath = () => join(directory, "library.sqlite.pre-v5");

  /** A version-4 database: songs moved to files, `bytes` still filled. */
  const versionFourDatabase = () => {
    const database = new DatabaseSync(join(directory, "library.sqlite"));
    migrateSqliteSchema(database, sqliteSteps({ musicDirectory: musicDirectory() }).slice(0, 3));
    SONGS.forEach(({ id, bytes }, index) =>
      database.exec(
        `INSERT INTO music (id, content_type, bytes, uploaded_at) VALUES ('${id}', 'audio/mp4', x'${bytes.reduce((hex, byte) => hex + byte.toString(16).padStart(2, "0"), "")}', ${1000 + index})`,
      ),
    );
    migrateSqliteSchema(database, sqliteSteps({ musicDirectory: musicDirectory() }).slice(0, 4));
    return database;
  };

  const musicColumns = (database: DatabaseSync) =>
    database
      .prepare("PRAGMA table_info(music)")
      .all()
      .map((column) => column["name"]);
  const version = (database: DatabaseSync) => database.prepare("PRAGMA user_version").get();
  const options = () => ({
    musicDirectory: musicDirectory(),
    backupPath: join(directory, "library.sqlite.pre-v4"),
  });
  const firstFile = () => {
    const database = versionFourDatabase();
    const hash = String(
      database.prepare("SELECT file_hash FROM music ORDER BY id").get()?.["file_hash"],
    );
    return { database, path: join(musicDirectory(), hash) };
  };

  it("is the newest schema version", () => {
    expect(SQLITE_SCHEMA_VERSION).toBe(DROP_STEP_VERSION);
  });

  it("drops bytes, keeps every other column and stamps version 5", () => {
    const database = versionFourDatabase();
    const before = database.prepare("SELECT id, file_hash, size, uploaded_at FROM music").all();

    openSqliteRepository(database, ignoreLog, options());

    expect(musicColumns(database)).not.toContain("bytes");
    expect(database.prepare("SELECT id, file_hash, size, uploaded_at FROM music").all()).toEqual(
      before,
    );
    expect(version(database)).toEqual({ user_version: DROP_STEP_VERSION });
  });

  it("copies the version-4 database to .pre-v5 first, bytes included", () => {
    openSqliteRepository(versionFourDatabase(), ignoreLog, options());

    const backup = new DatabaseSync(backupPath());
    expect(version(backup)).toEqual({ user_version: 4 });
    expect(musicColumns(backup)).toContain("bytes");
    expect(backup.prepare("SELECT count(*) AS songs FROM music").get()).toEqual({ songs: 2 });
    backup.close();
  });

  it("vacuums after the step, and only after it", () => {
    const database = versionFourDatabase();
    database.exec("CREATE TABLE padding (data BLOB)");
    database.exec("INSERT INTO padding VALUES (zeroblob(1000000)); DROP TABLE padding");
    const freeBefore = database.prepare("PRAGMA freelist_count").get()?.["freelist_count"];
    expect(freeBefore).toBeGreaterThan(0);

    vacuumAfterDropBytes(database, DROP_STEP_VERSION - 1);
    expect(database.prepare("PRAGMA freelist_count").get()?.["freelist_count"]).toBe(freeBefore);

    openSqliteRepository(database, ignoreLog, options());
    expect(database.prepare("PRAGMA freelist_count").get()).toEqual({ freelist_count: 0 });
  });

  it.each([
    ["a missing file", (path: string) => rmSync(path, { force: true }), /has no file/],
    [
      "a file of the wrong size",
      (path: string) => writeFileSync(path, new Uint8Array([1, 2, 3, 4])),
      /is 4 bytes, expected 3/,
    ],
    [
      "a file of the right size and another hash",
      (path: string) => writeFileSync(path, new Uint8Array([9, 9, 9])),
      /hashes to/,
    ],
  ])("aborts on %s and leaves the database untouched", (_name, damage, message) => {
    const { database, path } = firstFile();
    damage(path);
    const before = database.prepare("SELECT * FROM music ORDER BY id").all();

    expect(() => openSqliteRepository(database, ignoreLog, options())).toThrow(message);

    expect(version(database)).toEqual({ user_version: DROP_STEP_VERSION - 1 });
    expect(musicColumns(database)).toContain("bytes");
    expect(database.prepare("SELECT * FROM music ORDER BY id").all()).toEqual(before);
  });

  it("aborts on a row without file_hash", () => {
    const database = versionFourDatabase();
    database.exec("UPDATE music SET file_hash = NULL WHERE id = 'song-a'");
    expect(() => openSqliteRepository(database, ignoreLog, options())).toThrow(/no file_hash/);
    expect(musicColumns(database)).toContain("bytes");
  });

  it("stops when songs exist but no music directory is given", () => {
    const database = versionFourDatabase();
    expect(() => openSqliteRepository(database, ignoreLog)).toThrow(/music directory/);
    expect(version(database)).toEqual({ user_version: DROP_STEP_VERSION - 1 });
  });

  it("gives a new database the final shape, with no music directory needed", () => {
    const database = new DatabaseSync(":memory:");
    openSqliteRepository(database, ignoreLog);
    expect(musicColumns(database)).toEqual([
      "id",
      "content_type",
      "uploaded_at",
      "owner",
      "file_hash",
      "size",
    ]);
  });

  it("backs up nothing without a path", () => {
    const database = versionFourDatabase();
    backupBeforeSteps({})(database, DROP_STEP_VERSION);
    expect(existsSync(backupPath())).toBe(false);
  });

  it("keeps an existing .pre-v5 backup instead of overwriting it", () => {
    writeFileSync(backupPath(), "earlier backup");
    openSqliteRepository(versionFourDatabase(), ignoreLog, options());

    expect(readFileSync(backupPath(), "utf8")).toBe("earlier backup");
  });

  it("refuses a backup path that does not end in .pre-v4 rather than drop unbacked", () => {
    expect(() => backupBeforeSteps({ backupPath: join(directory, "library.sqlite.bak") })).toThrow(
      ".pre-v4",
    );
  });
});
