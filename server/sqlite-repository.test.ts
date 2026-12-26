import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { describeLibraryRepositoryContract } from "./repository-contract";
import { music, OPENS_RECORDED_SINCE } from "./repository-contract-fixtures";
import { openSqliteRepository } from "./sqlite-repository";
import {
  migrateSqliteSchema,
  NewerSqliteSchemaError,
  SQLITE_SCHEMA_VERSION,
  sqliteSteps,
} from "./sqlite-schema";
import { SERVER_DOCUMENT_FORMAT_VERSION } from "../src/server-library/server-document";
import { without } from "../src/server-library/server-document-fixtures";
import { sampleDocument } from "./testing/library-harness";

const IN_MEMORY = ":memory:";

const ignoreLog = () => undefined;

/** A directory for the music files version 1's song moves to; removed after the run. */
const musicDirectoryFixture = () => {
  let root = "";
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "glissando-sqlite-chain-"));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));
  return () => ({ musicDirectory: join(root, "music") });
};

describeLibraryRepositoryContract("SQLite", () =>
  openSqliteRepository(new DatabaseSync(IN_MEMORY), ignoreLog, { now: () => OPENS_RECORDED_SINCE }),
);

describe("openSqliteRepository", () => {
  const migration = musicDirectoryFixture();
  it("rethrows the original error and logs it when the rollback itself fails", () => {
    const database = new DatabaseSync(IN_MEMORY);
    const logged: string[] = [];
    const repository = openSqliteRepository(database, (line) => logged.push(line));
    const failure = new Error("work failed");

    expect(() =>
      repository.inTransaction(() => {
        database.exec("COMMIT");
        throw failure;
      }),
    ).toThrow(failure);
    expect(logged).toEqual([expect.stringContaining("rollback failed")]);
  });

  it("creates its tables once, so a database opened again keeps what it had", () => {
    const database = new DatabaseSync(IN_MEMORY);
    openSqliteRepository(database, ignoreLog).insertMusic(music("music-a", 1000));
    expect(openSqliteRepository(database, ignoreLog).findMusic("music-a")).toBeDefined();
  });

  it("stamps the schema version, also on a database its tables were created in before", () => {
    const database = new DatabaseSync(IN_MEMORY);
    database.exec(readFileSync(new URL("./testing/sqlite-version-1.sql", import.meta.url), "utf8"));
    openSqliteRepository(database, ignoreLog, migration());
    expect(database.prepare("PRAGMA user_version").get()).toEqual({
      user_version: SQLITE_SCHEMA_VERSION,
    });
  });

  it("refuses a database a newer schema version wrote and leaves it as it was", () => {
    const database = new DatabaseSync(IN_MEMORY);
    const newer = SQLITE_SCHEMA_VERSION + 1;
    database.exec(`PRAGMA user_version = ${newer}`);
    expect(() => openSqliteRepository(database, ignoreLog)).toThrow(NewerSqliteSchemaError);
    expect(database.prepare("PRAGMA user_version").get()).toEqual({ user_version: newer });
    expect(database.prepare("SELECT count(*) AS tables FROM sqlite_schema").get()).toEqual({
      tables: 0,
    });
  });

  it("turns foreign keys on, so deleting a slideshow deletes its share link in a database opened without them", () => {
    const database = new DatabaseSync(IN_MEMORY, { enableForeignKeyConstraints: false });
    const repository = openSqliteRepository(database, ignoreLog);
    repository.insertSlideshow({
      id: "show-a",
      revision: 1,
      createdAt: 1000,
      kind: "slideshow",
      document: sampleDocument(),
    });
    repository.share("show-a", { token: "AAAAAAAAAAAAAAAAAAAAAA", createdAt: 2000 });
    repository.deleteSlideshow("show-a");
    expect(database.prepare("SELECT count(*) AS links FROM share_links").get()).toEqual({
      links: 0,
    });
  });

  it("lists the readable slideshows past one it cannot read, and logs the unreadable one's id and reason", () => {
    const database = new DatabaseSync(IN_MEMORY);
    const logged: string[] = [];
    const repository = openSqliteRepository(database, (line) => logged.push(line));
    repository.insertSlideshow({
      id: "show-a",
      revision: 1,
      createdAt: 1000,
      kind: "slideshow",
      document: sampleDocument(),
    });
    database
      .prepare(`INSERT INTO slideshows (id, revision, created_at, document) VALUES (?, ?, ?, ?)`)
      .run("show-newer", 1, 2000, JSON.stringify({ ...sampleDocument(), formatVersion: 99 }));

    expect(repository.listSlideshows().map(({ id }) => id)).toEqual(["show-a"]);
    expect(logged).toEqual([expect.stringMatching(/show-newer.*formatVersion/)]);
  });

  it("lists a document of an older format version as the current version", () => {
    const database = new DatabaseSync(IN_MEMORY);
    const repository = openSqliteRepository(database, ignoreLog);
    const { slideshow } = sampleDocument();
    const versionOneShow = {
      ...without(slideshow, "songs"),
      pictures: slideshow.pictures.map((picture) => without(picture, "colours")),
      music: {
        musicId: "music-1",
        fileName: "track.m4a",
        durationMs: 60000,
        mimeType: "audio/mp4",
      },
    };
    database
      .prepare(`INSERT INTO slideshows (id, revision, created_at, document) VALUES (?, ?, ?, ?)`)
      .run(
        "show-old",
        1,
        2000,
        JSON.stringify({ ...sampleDocument(), formatVersion: 1, slideshow: versionOneShow }),
      );

    expect(repository.listSlideshows()).toMatchObject([
      {
        id: "show-old",
        document: {
          formatVersion: SERVER_DOCUMENT_FORMAT_VERSION,
          slideshow: { songs: [{ musicId: "music-1" }] },
        },
      },
    ]);
  });
});

describe("the SQLite schema chain", () => {
  const migration = musicDirectoryFixture();
  const versionOneDatabase = () => {
    const database = new DatabaseSync(IN_MEMORY);
    database.exec(readFileSync(new URL("./testing/sqlite-version-1.sql", import.meta.url), "utf8"));
    const document = readFileSync(
      new URL(
        "../src/server-library/testing/server-format-versions/server-format-07.json",
        import.meta.url,
      ),
      "utf8",
    );
    database
      .prepare("INSERT INTO slideshows (id, revision, created_at, document) VALUES (?, ?, ?, ?)")
      .run("show-v1", 3, 2000, document);
    return database;
  };

  it("opens a version 1 database with its slideshows and music intact", () => {
    const repository = openSqliteRepository(versionOneDatabase(), ignoreLog, migration());

    expect(repository.listSlideshows().map(({ id, revision }) => ({ id, revision }))).toEqual([
      { id: "show-v1", revision: 3 },
    ]);
    expect(repository.findMusic("music-v1")?.contentType).toBe("audio/mp4");
  });

  it("adds an empty owner column to the stored items in version 2", () => {
    const database = versionOneDatabase();
    migrateSqliteSchema(database, sqliteSteps(migration()));

    for (const table of ["slideshows", "music", "share_links"]) {
      const columns = database.prepare(`PRAGMA table_info(${table})`).all();
      expect(columns).toContainEqual(expect.objectContaining({ name: "owner", notnull: 0 }));
    }
    expect(database.prepare("SELECT owner FROM slideshows").get()).toEqual({ owner: null });
  });

  it("adds an empty expiry to the share links in version 3, keeping a link made before", () => {
    const database = versionOneDatabase();
    database.exec(
      "INSERT INTO share_links (slideshow_id, token, created_at) VALUES ('show-v1', 'tok', 7)",
    );
    const repository = openSqliteRepository(database, ignoreLog, migration());

    expect(repository.shareOf("show-v1")).toEqual({ token: "tok", createdAt: 7 });
    expect(database.prepare("SELECT expires_at FROM share_links").get()).toEqual({
      expires_at: null,
    });
  });

  it("runs only the steps after the database's version and stamps each", () => {
    const database = versionOneDatabase();
    const ran: number[] = [];
    migrateSqliteSchema(database, [
      () => ran.push(1),
      (db) => {
        ran.push(2);
        db.exec("CREATE TABLE added (id TEXT)");
      },
    ]);

    expect(ran).toEqual([2]);
    expect(database.prepare("PRAGMA user_version").get()).toEqual({ user_version: 2 });
  });

  it("rolls a failing step back and keeps the version before it", () => {
    const database = versionOneDatabase();
    const failing = (db: DatabaseSync) => {
      db.exec("CREATE TABLE half (id TEXT)");
      throw new Error("step failed");
    };

    expect(() => migrateSqliteSchema(database, [() => undefined, failing])).toThrow("step failed");
    expect(database.prepare("PRAGMA user_version").get()).toEqual({ user_version: 1 });
    expect(database.prepare("SELECT name FROM sqlite_schema WHERE name = 'half'").get()).toBe(
      undefined,
    );
  });
});
