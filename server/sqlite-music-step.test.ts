import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openSqliteRepository } from "./sqlite-repository";
import { NewerSqliteSchemaError, SQLITE_SCHEMA_VERSION } from "./sqlite-schema";
import { writeMusicFileSync } from "./music-files-sync";

const MUSIC_STEP_VERSION = 4;
const SONGS = [
  { id: "song-a", bytes: new Uint8Array([1, 2, 3]) },
  { id: "song-b", bytes: new Uint8Array([4, 5, 6, 7]) },
  { id: "song-c", bytes: new Uint8Array([8]) },
];

const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const ignoreLog = () => undefined;

describe("SQLite step 4: music files and file_hash", () => {
  let directory: string;
  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), "glissando-music-step-"));
  });
  afterEach(() => rmSync(directory, { recursive: true, force: true }));

  const musicDirectory = () => join(directory, "music");
  const backupPath = () => join(directory, "library.sqlite.pre-v4");

  /** A database as step 3 left it, holding several songs. */
  const versionThreeDatabase = () => {
    const database = new DatabaseSync(":memory:");
    database.exec(readFileSync(new URL("./testing/sqlite-version-1.sql", import.meta.url), "utf8"));
    database.exec("DELETE FROM music");
    database.exec(
      "ALTER TABLE slideshows ADD COLUMN owner TEXT; ALTER TABLE music ADD COLUMN owner TEXT;" +
        "ALTER TABLE share_links ADD COLUMN owner TEXT; ALTER TABLE share_links ADD COLUMN expires_at INTEGER;" +
        "PRAGMA user_version = 3;",
    );
    SONGS.forEach(({ id, bytes }, index) =>
      database
        .prepare("INSERT INTO music (id, content_type, bytes, uploaded_at) VALUES (?, ?, ?, ?)")
        .run(id, "audio/mp4", bytes, 1000 + index),
    );
    return database;
  };

  const dump = (database: DatabaseSync) =>
    database.prepare("SELECT * FROM music ORDER BY id").all();
  const files = () => readdirSync(musicDirectory()).sort();

  it("raises the schema version to 4", () => {
    expect(SQLITE_SCHEMA_VERSION).toBe(MUSIC_STEP_VERSION);
  });

  it("writes each song to a hash-named file, fills file_hash and size, and keeps bytes", () => {
    const database = versionThreeDatabase();
    const repository = openSqliteRepository(database, ignoreLog, {
      musicDirectory: musicDirectory(),
      backupPath: backupPath(),
    });

    for (const { id, bytes } of SONGS) {
      expect(repository.findMusic(id)).toMatchObject({ hash: sha256(bytes), size: bytes.length });
      expect(database.prepare("SELECT bytes FROM music WHERE id = ?").get(id)?.["bytes"]).toEqual(
        bytes,
      );
      expect([...readFileSync(join(musicDirectory(), sha256(bytes)))]).toEqual([...bytes]);
    }
    expect(files()).toEqual(SONGS.map(({ bytes }) => sha256(bytes)).sort());
  });

  it("copies the database to .pre-v4 before the step and leaves an existing copy alone", () => {
    const options = { musicDirectory: musicDirectory(), backupPath: backupPath() };
    openSqliteRepository(versionThreeDatabase(), ignoreLog, options);

    const backup = new DatabaseSync(backupPath());
    expect(backup.prepare("PRAGMA user_version").get()).toEqual({ user_version: 3 });
    expect(backup.prepare("SELECT count(*) AS songs FROM music").get()).toEqual({ songs: 3 });
    expect(
      backup
        .prepare("PRAGMA table_info(music)")
        .all()
        .map((column) => column["name"]),
    ).not.toContain("file_hash");
    backup.close();

    rmSync(musicDirectory(), { recursive: true });
    const second = versionThreeDatabase();
    second.exec("DELETE FROM music");
    openSqliteRepository(second, ignoreLog, options);
    const kept = new DatabaseSync(backupPath());
    expect(kept.prepare("SELECT count(*) AS songs FROM music").get()).toEqual({ songs: 3 });
  });

  it("rerun after a crash half-way changes nothing a clean run would not", () => {
    const database = versionThreeDatabase();
    let writes = 0;
    const crashing = (dir: string, bytes: Uint8Array) => {
      if (++writes === 2) throw new Error("power cut");
      return writeMusicFileSync(dir, bytes);
    };

    expect(() =>
      openSqliteRepository(database, ignoreLog, {
        musicDirectory: musicDirectory(),
        backupPath: backupPath(),
        writeMusicFile: crashing,
      }),
    ).toThrow("power cut");
    expect(database.prepare("PRAGMA user_version").get()).toEqual({ user_version: 3 });
    expect(files()).toHaveLength(1);

    openSqliteRepository(database, ignoreLog, {
      musicDirectory: musicDirectory(),
      backupPath: backupPath(),
    });
    const afterRerun = dump(database);
    expect(files()).toHaveLength(3);
    expect(afterRerun).toHaveLength(3);

    openSqliteRepository(database, ignoreLog, { musicDirectory: musicDirectory() });
    expect(dump(database)).toEqual(afterRerun);
    expect(files()).toHaveLength(3);
  });

  it("accepts a file a crashed run already wrote and replaces one of the wrong size", () => {
    const [first, second] = SONGS as [(typeof SONGS)[number], (typeof SONGS)[number]];
    mkdirSync(musicDirectory(), { recursive: true });
    writeMusicFileSync(musicDirectory(), first.bytes);
    const damaged = join(musicDirectory(), sha256(second.bytes));
    writeFileSync(damaged, new Uint8Array([9]));

    openSqliteRepository(versionThreeDatabase(), ignoreLog, { musicDirectory: musicDirectory() });
    expect([...readFileSync(damaged)]).toEqual([...second.bytes]);
    expect(files()).toHaveLength(3);
  });

  it("gives a new database the final shape, with no music directory needed", () => {
    const database = new DatabaseSync(":memory:");
    openSqliteRepository(database, ignoreLog);
    const columns = database
      .prepare("PRAGMA table_info(music)")
      .all()
      .map((c) => c["name"]);
    expect(columns).toEqual(expect.arrayContaining(["file_hash", "size", "bytes"]));
  });

  it("refuses a newer version untouched", () => {
    const database = versionThreeDatabase();
    database.exec(`PRAGMA user_version = ${SQLITE_SCHEMA_VERSION + 1}`);
    expect(() =>
      openSqliteRepository(database, ignoreLog, { musicDirectory: musicDirectory() }),
    ).toThrow(NewerSqliteSchemaError);
    expect(dump(database)).toHaveLength(3);
    expect(existsSync(musicDirectory())).toBe(false);
  });

  it("stops with a clear error when songs exist but no music directory is given", () => {
    const database = versionThreeDatabase();
    expect(() => openSqliteRepository(database, ignoreLog)).toThrow(/music directory/);
    expect(database.prepare("PRAGMA user_version").get()).toEqual({ user_version: 3 });
  });
});
