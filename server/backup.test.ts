import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import { backupLibrary } from "./backup";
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

describe("backupLibrary", () => {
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

    backupLibrary(live, directory, target);

    const copy = openSqliteRepository(new DatabaseSync(target), ignoreLog);
    expect(copy.listSlideshows().map((record) => record.id)).toEqual(["show-a"]);
  });

  it("refuses to overwrite an existing file", () => {
    const directory = temporaryDirectory();
    const live = new DatabaseSync(join(directory, "library.sqlite"));
    openSqliteRepository(live, ignoreLog);
    const target = join(directory, "backup.sqlite");
    backupLibrary(live, directory, target);

    expect(() => backupLibrary(live, directory, target)).toThrow();
  });

  /** A data directory with one song, one picture and an upload of each under way. */
  const withFiles = () => {
    const directory = temporaryDirectory();
    const live = new DatabaseSync(join(directory, "library.sqlite"));
    openSqliteRepository(live, ignoreLog);
    mkdirSync(join(directory, "pictures", "show-a"), { recursive: true });
    mkdirSync(join(directory, "music"), { recursive: true });
    writeFileSync(join(directory, "pictures", "show-a", "hash-1"), "picture");
    writeFileSync(join(directory, "pictures", "show-a", "upload-1.tmp"), "half a pic");
    writeFileSync(join(directory, "music", "hash-2"), "song");
    writeFileSync(join(directory, "music", "upload-2.tmp"), "half a song");
    const target = join(directory, "backup.sqlite");
    return { directory, live, target, files: `${target}.files` };
  };

  it("includes the picture folder", () => {
    const { directory, live, target, files } = withFiles();

    backupLibrary(live, directory, target);

    expect(readFileSync(join(files, "pictures", "show-a", "hash-1"), "utf8")).toBe("picture");
  });

  it("includes the music folder", () => {
    const { directory, live, target, files } = withFiles();

    backupLibrary(live, directory, target);

    expect(readFileSync(join(files, "music", "hash-2"), "utf8")).toBe("song");
  });

  it("leaves out uploads under way", () => {
    const { directory, live, target, files } = withFiles();

    backupLibrary(live, directory, target);

    expect(readdirSync(join(files, "pictures", "show-a"))).toEqual(["hash-1"]);
    expect(readdirSync(join(files, "music"))).toEqual(["hash-2"]);
  });

  it("skips a file that is gone once it is copied, and copies the others", () => {
    const { directory, live, target, files } = withFiles();
    // A dangling link is listed like a file, and copying it finds nothing.
    symlinkSync(join(directory, "gone"), join(directory, "music", "hash-0"));

    backupLibrary(live, directory, target);

    expect(readdirSync(join(files, "music"))).toEqual(["hash-2"]);
  });

  it("copies the files, so a later change of the original leaves the backup alone", () => {
    const { directory, live, target, files } = withFiles();
    backupLibrary(live, directory, target);

    writeFileSync(join(directory, "music", "hash-2"), "changed");

    expect(readFileSync(join(files, "music", "hash-2"), "utf8")).toBe("song");
  });

  it("refuses an existing files folder, naming it, and writes nothing", () => {
    const { directory, live, target, files } = withFiles();
    mkdirSync(files, { recursive: true });

    expect(() => backupLibrary(live, directory, target)).toThrow(files);

    expect(readdirSync(files)).toEqual([]);
    expect(existsSync(target)).toBe(false);
  });

  it("leaves no files folder behind when the database file exists", () => {
    const { directory, live, target, files } = withFiles();
    writeFileSync(target, "an older backup");

    expect(() => backupLibrary(live, directory, target)).toThrow();

    expect(readFileSync(target, "utf8")).toBe("an older backup");
    expect(existsSync(files)).toBe(false);
  });
});
