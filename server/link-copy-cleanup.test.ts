import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { startLinkCopyCleanup } from "./link-copy-cleanup";
import { openFsPictureFileStore } from "./picture-files";
import { libraryHarness } from "./testing/library-harness";
import { createLinkCopy, jpeg, sha256 } from "./testing/link-copy";
import { shareOf } from "./testing/shared-library";

const DAY_MS = 24 * 60 * 60 * 1000;
const DAY_SECONDS = 24 * 60 * 60;
const NOTHING_DELETED = "clean-up deleted: link copies 0, orphaned picture files 0";

const directories: string[] = [];
afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true });
});

/** A library with its pictures on disk, and the clean-up on a scheduler the test ticks. */
async function cleanupHarness() {
  const directory = mkdtempSync(join(tmpdir(), "glissando-cleanup-"));
  directories.push(directory);
  const library = libraryHarness(await openFsPictureFileStore(directory));
  const scheduled: { everyMs: number; tick: () => void }[] = [];
  const lines: string[] = [];
  const errors: string[] = [];
  let finished: () => void = () => undefined;
  const nextRun = () => new Promise<void>((resolve) => (finished = resolve));
  /** Starts the service's clean-up and waits for the line its first run logs. */
  const start = async () => {
    const run = nextRun();
    startLinkCopyCleanup({
      repository: library.repository,
      pictureFiles: library.pictureFiles,
      picturesDirectory: directory,
      now: library.now,
      repeatEvery: (everyMs, tick) => {
        scheduled.push({ everyMs, tick });
        return () => undefined;
      },
      log: (line) => {
        lines.push(line);
        finished();
      },
      logError: (line) => errors.push(line),
    });
    await run;
  };
  const tick = async () => {
    const run = nextRun();
    for (const { tick } of scheduled) tick();
    await run;
  };
  const pathOf = (id: string, name: string) => join(directory, id, name);
  /** A file no row names, last written `ageMs` before the library's clock. */
  const leaveFile = (id: string, name: string, ageMs: number) => {
    mkdirSync(join(directory, id), { recursive: true });
    writeFileSync(pathOf(id, name), "left behind");
    setAge(id, name, ageMs);
  };
  const setAge = (id: string, name: string, ageMs: number) => {
    const writtenAt = (library.now() - ageMs) / 1000;
    utimesSync(pathOf(id, name), writtenAt, writtenAt);
  };
  /** Listed in the picture folder, but nothing is found there; `target` may be the link itself. */
  const leaveLink = (path: string, target: string) =>
    symlinkSync(join(directory, target), join(directory, path));
  const share = (id: string, expiresInSeconds?: number) =>
    library.send("POST", shareOf(id), { body: { expiresInSeconds } });
  const exists = (id: string) => library.repository.findSlideshow(id) !== undefined;
  const hasFile = (id: string, name: string) => existsSync(pathOf(id, name));
  return {
    library,
    scheduled,
    lines,
    errors,
    start,
    tick,
    leaveFile,
    leaveLink,
    setAge,
    share,
    exists,
    hasFile,
  };
}

describe("the clean-up of link copies", () => {
  it("removes a copy without a link once it is a day old and keeps a younger one", async () => {
    const { library, lines, start, exists, hasFile } = await cleanupHarness();
    const old = await createLinkCopy(library, jpeg(1));
    library.advanceClock(1);
    const younger = await createLinkCopy(library, jpeg(1));
    library.advanceClock(DAY_MS);

    await start();

    expect([exists(younger), hasFile(younger, sha256(jpeg(1)))]).toEqual([true, true]);
    expect([exists(old), hasFile(old, sha256(jpeg(1)))]).toEqual([false, false]);
    expect(lines).toEqual(["clean-up deleted: link copies 1, orphaned picture files 0"]);
  });

  it("keeps a copy whose link expired less than 30 days ago and removes it after", async () => {
    const { library, start, tick, share, exists, hasFile } = await cleanupHarness();
    const expiring = await createLinkCopy(library, jpeg(1));
    const lasting = await createLinkCopy(library, jpeg(2));
    share(expiring, DAY_SECONDS);
    share(lasting);
    library.advanceClock(31 * DAY_MS);

    await start();
    expect([exists(expiring), hasFile(expiring, sha256(jpeg(1)))]).toEqual([true, true]);

    library.advanceClock(1);
    await tick();
    expect([exists(lasting), hasFile(lasting, sha256(jpeg(2)))]).toEqual([true, true]);
    expect([exists(expiring), hasFile(expiring, sha256(jpeg(1)))]).toEqual([false, false]);
  });

  it("keeps every ordinary slideshow, shared, expired or never shared", async () => {
    const { library, lines, start, share, exists } = await cleanupHarness();
    const expired = library.create();
    share(expired, DAY_SECONDS);
    const neverShared = library.create();
    library.advanceClock(365 * DAY_MS);

    await start();

    expect(lines).toEqual([NOTHING_DELETED]);
    expect([exists(expired), exists(neverShared)]).toEqual([true, true]);
  });

  it("removes an orphaned file older than a day and keeps a fresh one", async () => {
    const { library, lines, start, share, leaveFile, setAge, hasFile } = await cleanupHarness();
    const id = await createLinkCopy(library, jpeg(1));
    share(id);
    const named = sha256(jpeg(1));
    setAge(id, named, 10 * DAY_MS);
    const [orphan, fresh] = ["a".repeat(64), "b".repeat(64)];
    const upload = "upload-00000000-0000-4000-8000-000000000009.tmp";
    leaveFile(id, orphan, DAY_MS + 1000);
    leaveFile(id, fresh, DAY_MS);
    leaveFile(id, upload, DAY_MS + 1000);
    leaveFile("deleted-slideshow", named, DAY_MS + 1000);

    await start();

    expect([hasFile(id, named), hasFile(id, fresh)]).toEqual([true, true]);
    expect([hasFile(id, orphan), hasFile(id, upload)]).toEqual([false, false]);
    expect(hasFile("deleted-slideshow", named)).toBe(false);
    expect(lines).toEqual(["clean-up deleted: link copies 0, orphaned picture files 3"]);
  });

  it("leaves files alone that the server never writes", async () => {
    const { lines, start, leaveFile, hasFile } = await cleanupHarness();
    leaveFile("show-a", "notes.txt", 10 * DAY_MS);
    leaveFile("backup.sqlite.files", "a".repeat(64), 10 * DAY_MS);
    leaveFile(".", "a".repeat(64), 10 * DAY_MS);

    await start();

    expect(lines).toEqual([NOTHING_DELETED]);
    expect(hasFile("show-a", "notes.txt")).toBe(true);
    expect(hasFile("backup.sqlite.files", "a".repeat(64))).toBe(true);
    expect(hasFile(".", "a".repeat(64))).toBe(true);
  });

  it("skips a folder and a file that are gone once it looks at them", async () => {
    const { lines, errors, start, leaveFile, leaveLink, hasFile } = await cleanupHarness();
    leaveFile("show-a", "a".repeat(64), DAY_MS + 1000);
    leaveLink(join("show-a", "b".repeat(64)), "gone");
    leaveLink("show-gone", "gone");

    await start();

    expect(errors).toEqual([]);
    expect(lines).toEqual(["clean-up deleted: link copies 0, orphaned picture files 1"]);
    expect(hasFile("show-a", "a".repeat(64))).toBe(false);
  });

  it("logs a folder it cannot read and still cleans up the others", async () => {
    const { lines, errors, start, leaveFile, leaveLink, hasFile } = await cleanupHarness();
    leaveFile("show-a", "a".repeat(64), DAY_MS + 1000);
    leaveLink("show-loop", "show-loop");
    leaveFile("show-z", "a".repeat(64), DAY_MS + 1000);

    await start();

    expect(errors).toEqual([
      expect.stringContaining("clean-up: picture folder show-loop not cleaned up: Error: ELOOP"),
    ]);
    expect(lines).toEqual(["clean-up deleted: link copies 0, orphaned picture files 2"]);
    expect([hasFile("show-a", "a".repeat(64)), hasFile("show-z", "a".repeat(64))]).toEqual([
      false,
      false,
    ]);
  });

  it("runs at start and then daily", async () => {
    const { library, scheduled, lines, start, tick, exists } = await cleanupHarness();
    await start();
    expect(lines).toEqual([NOTHING_DELETED]);
    expect(scheduled.map(({ everyMs }) => everyMs)).toEqual([DAY_MS]);
    const id = await createLinkCopy(library, jpeg(1));
    library.advanceClock(DAY_MS + 1);

    await tick();

    expect(lines).toHaveLength(2);
    expect(exists(id)).toBe(false);
  });

  it("logs a copy it cannot delete and still removes the others", async () => {
    const { library, lines, errors, start, exists } = await cleanupHarness();
    const broken = await createLinkCopy(library, jpeg(1));
    const other = await createLinkCopy(library, jpeg(2));
    library.advanceClock(DAY_MS + 1);
    const { deleteSlideshow } = library.repository;
    library.repository.deleteSlideshow = (id) => {
      if (id === broken) throw new Error("disk is full");
      deleteSlideshow(id);
    };

    await start();

    expect(errors).toEqual([`clean-up: link copy ${broken} not deleted: Error: disk is full`]);
    expect(lines).toEqual(["clean-up deleted: link copies 1, orphaned picture files 0"]);
    expect([exists(broken), exists(other)]).toEqual([true, false]);
  });
});
