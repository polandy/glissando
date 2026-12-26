import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { documentTitled } from "./repository-contract-fixtures";
import { openSqliteRepository } from "./sqlite-repository";
import { migrateSqliteSchema, SQLITE_SCHEMA_VERSION, sqliteSteps } from "./sqlite-schema";

const KIND_STEP_VERSION = 7;
const ignoreLog = () => undefined;

/** A version-6 database holding the slideshows `ids`. */
function versionSixDatabase(ids: readonly string[]): DatabaseSync {
  const database = new DatabaseSync(":memory:");
  migrateSqliteSchema(database, sqliteSteps().slice(0, KIND_STEP_VERSION - 1));
  const insert = database.prepare(
    "INSERT INTO slideshows (id, revision, created_at, document) VALUES (?, ?, ?, ?)",
  );
  ids.forEach((id, index) => insert.run(id, 3, index, JSON.stringify(documentTitled(id))));
  return database;
}

describe("SQLite step 7: the slideshow's kind", () => {
  it("migrates to the new version and marks every existing row as a slideshow", () => {
    expect(SQLITE_SCHEMA_VERSION).toBe(KIND_STEP_VERSION);
    const database = versionSixDatabase(["show-a", "show-b"]);

    const repository = openSqliteRepository(database, ignoreLog);

    expect(database.prepare("PRAGMA user_version").get()).toEqual({
      user_version: KIND_STEP_VERSION,
    });
    expect(database.prepare("SELECT id, kind FROM slideshows ORDER BY id").all()).toEqual([
      { id: "show-a", kind: "slideshow" },
      { id: "show-b", kind: "slideshow" },
    ]);
    expect(repository.listSlideshows()).toEqual([
      {
        id: "show-b",
        revision: 3,
        createdAt: 1,
        kind: "slideshow",
        document: documentTitled("show-b"),
      },
      {
        id: "show-a",
        revision: 3,
        createdAt: 0,
        kind: "slideshow",
        document: documentTitled("show-a"),
      },
    ]);
  });

  it("fails loud on a row whose kind it does not know", () => {
    const database = versionSixDatabase(["show-a"]);
    const repository = openSqliteRepository(database, ignoreLog);
    expect(repository.findSlideshow("show-a")).toBeDefined();

    database.exec("UPDATE slideshows SET kind = 'other'");

    expect(() => repository.findSlideshow("show-a")).toThrow(/kind.*other/);
  });
});
