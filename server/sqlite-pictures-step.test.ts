import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { documentTitled } from "./repository-contract-fixtures";
import { openSqliteRepository } from "./sqlite-repository";
import { migrateSqliteSchema, SQLITE_SCHEMA_VERSION, sqliteSteps } from "./sqlite-schema";

const PICTURES_STEP_VERSION = 6;
const ignoreLog = () => undefined;

describe("SQLite step 6: the pictures table", () => {
  it("is the newest schema version", () => {
    expect(SQLITE_SCHEMA_VERSION).toBe(PICTURES_STEP_VERSION);
  });

  it("migrates a version-5 database to 6 and keeps its slideshows", () => {
    const database = new DatabaseSync(":memory:");
    migrateSqliteSchema(database, sqliteSteps().slice(0, PICTURES_STEP_VERSION - 1));
    const document = documentTitled("Kept");
    database
      .prepare("INSERT INTO slideshows (id, revision, created_at, document) VALUES (?, ?, ?, ?)")
      .run("show-a", 3, 1000, JSON.stringify(document));

    const repository = openSqliteRepository(database, ignoreLog);

    expect(database.prepare("PRAGMA user_version").get()).toEqual({
      user_version: PICTURES_STEP_VERSION,
    });
    expect(repository.findSlideshow("show-a")).toEqual({
      id: "show-a",
      revision: 3,
      createdAt: 1000,
      document,
    });
    expect(
      database
        .prepare("PRAGMA table_info(pictures)")
        .all()
        .map((column) => [column["name"], column["pk"]]),
    ).toEqual([
      ["slideshow_id", 1],
      ["sha256", 2],
      ["bytes", 0],
      ["created_at", 0],
    ]);
    expect(repository.listPictures("show-a")).toEqual([]);
  });
});
