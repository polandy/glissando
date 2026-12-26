import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { openSqliteRepository } from "./sqlite-repository";

const STEP_RAN_AT = Date.UTC(2026, 11, 26, 9, 30);
const LATER = STEP_RAN_AT + 1000;
const ignoreLog = () => undefined;

const versionSevenDatabase = () => {
  const database = new DatabaseSync(":memory:");
  database.exec(readFileSync(new URL("./testing/sqlite-version-7.sql", import.meta.url), "utf8"));
  return database;
};
const rowsOf = (database: DatabaseSync, table: string) =>
  database.prepare(`SELECT * FROM ${table} ORDER BY 1`).all();

describe("SQLite step 8: the day a link was last opened", () => {
  it("opens a version-7 database, keeps every row and leaves the new column empty", () => {
    const database = versionSevenDatabase();
    const tables = ["slideshows", "music", "pictures"];
    const before = tables.map((table) => rowsOf(database, table));
    const links = rowsOf(database, "share_links");
    expect(before.map((rows) => rows.length)).toEqual([2, 1, 1]);
    expect(links).toHaveLength(2);

    const repository = openSqliteRepository(database, ignoreLog, { now: () => STEP_RAN_AT });

    expect(database.prepare("PRAGMA user_version").get()).toEqual({ user_version: 8 });
    expect(tables.map((table) => rowsOf(database, table))).toEqual(before);
    expect(rowsOf(database, "share_links")).toEqual(
      links.map((link) => ({ ...link, last_opened_at: null })),
    );
    expect(repository.listSlideshows().map(({ id }) => id)).toEqual(["show-v7"]);
    expect(repository.linkCopiesWithLink()).toMatchObject([
      { id: "copy-v7", pictureBytes: 1234, document: { slideshow: { title: "Copy" } } },
    ]);
  });

  it("keeps the time the step ran when the database is opened again", () => {
    const database = versionSevenDatabase();
    openSqliteRepository(database, ignoreLog, { now: () => STEP_RAN_AT });

    const again = openSqliteRepository(database, ignoreLog, { now: () => LATER });

    expect(again.opensRecordedSince()).toBe(STEP_RAN_AT);
  });
});

describe("the SQLite list of link copies", () => {
  it("leaves out a copy it cannot read and logs its id and the reason", () => {
    const database = versionSevenDatabase();
    const logged: string[] = [];
    const repository = openSqliteRepository(database, (line) => logged.push(line));
    database.exec(`
      INSERT INTO slideshows (id, revision, created_at, document, kind)
        VALUES ('copy-newer', 1, 3000, '{"format":"glissando-server","formatVersion":99,"slideshow":{}}', 'linkCopy');
      INSERT INTO share_links (slideshow_id, token, created_at)
        VALUES ('copy-newer', 'CCCCCCCCCCCCCCCCCCCCCC', 3000);
    `);

    expect(repository.linkCopiesWithLink().map(({ id }) => id)).toEqual(["copy-v7"]);
    expect(logged).toEqual([expect.stringMatching(/copy-newer.*formatVersion/)]);
    expect(logged.join()).not.toContain("CCCCCCCCCCCCCCCCCCCCCC");
  });
});
