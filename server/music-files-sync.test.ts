import { mkdtempSync, readdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { writeMusicFileSync } from "./music-files-sync";

const directories: string[] = [];
const temporaryDirectory = () => {
  const directory = mkdtempSync(join(tmpdir(), "music-files-sync-"));
  directories.push(directory);
  return directory;
};
afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true });
});

describe("writing a music file without awaiting", () => {
  it("syncs the file before the rename and the folder after it", () => {
    const directory = join(temporaryDirectory(), "music");
    const steps: string[][] = [];
    const stored = writeMusicFileSync(directory, new TextEncoder().encode("song"), {
      sync: (path) => steps.push(["sync", basename(path)]),
      rename: (from, to) => {
        steps.push(["rename", basename(from), basename(to)]);
        renameSync(from, to);
      },
    });
    const temporary = steps[0]?.[1] ?? "";
    expect(temporary).toMatch(/^upload-.*\.tmp$/);
    expect(steps).toEqual([
      ["sync", temporary],
      ["rename", temporary, stored.hash],
      ["sync", "music"],
    ]);
    expect(readdirSync(directory)).toEqual([stored.hash]);
    expect(readFileSync(join(directory, stored.hash), "utf8")).toBe("song");
  });
});
