import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import { backupDatabase } from "./backup";
import { openSqliteRepository } from "./sqlite-repository";
import { sampleDocument } from "./testing/library-harness";

const ignoreLog = () => undefined;
const directories: string[] = [];
const temporaryDirectory = () => {
  const directory = mkdtempSync(join(tmpdir(), "glissando-backup-"));
  directories.push(directory);
  return directory;
};

afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true });
});

describe("backupDatabase", () => {
  it("copies a live database, slideshows included, into a file that opens on its own", () => {
    const directory = temporaryDirectory();
    const live = new DatabaseSync(join(directory, "library.sqlite"));
    const repository = openSqliteRepository(live, ignoreLog);
    repository.insertSlideshow({
      id: "show-a",
      revision: 1,
      createdAt: 1000,
      kind: "slideshow",
      document: sampleDocument(),
    });
    const target = join(directory, "backup.sqlite");

    backupDatabase(live, target);

    const copy = openSqliteRepository(new DatabaseSync(target), ignoreLog);
    expect(copy.listSlideshows().map((record) => record.id)).toEqual(["show-a"]);
  });

  it("refuses to overwrite an existing file", () => {
    const directory = temporaryDirectory();
    const live = new DatabaseSync(join(directory, "library.sqlite"));
    openSqliteRepository(live, ignoreLog);
    const target = join(directory, "backup.sqlite");
    backupDatabase(live, target);

    expect(() => backupDatabase(live, target)).toThrow();
  });
});
