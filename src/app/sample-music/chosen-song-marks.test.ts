import { describe, expect, it } from "vitest";
import { createMemoryStorage } from "../testing/memory-storage";
import { createStorageChosenSongMarks } from "./chosen-song-marks";

const KEY = "glissando.songChosenForYou";

function marksOver(storage = createMemoryStorage()) {
  const logged: unknown[] = [];
  const log = (error: unknown) => logged.push(error);
  return { storage, logged, marks: createStorageChosenSongMarks(storage, log) };
}

describe("createStorageChosenSongMarks", () => {
  it("remembers a mark across instances", () => {
    const { storage, marks } = marksOver();

    marks.add("show");

    expect(marksOver(storage).marks.has("show")).toBe(true);
    expect(marksOver(storage).marks.has("other")).toBe(false);
  });

  it("forgets a removed mark", () => {
    const { storage, marks } = marksOver();
    marks.add("show");
    marks.add("other");

    marks.remove("show");

    expect(marksOver(storage).marks.has("show")).toBe(false);
    expect(marksOver(storage).marks.has("other")).toBe(true);
  });

  it.each(["not json", '{"show":true}', "[1,2]"])(
    "reads a broken stored value as no marks: %s",
    (stored) => {
      const { marks, logged } = marksOver(createMemoryStorage({ [KEY]: stored }));

      expect(marks.has("show")).toBe(false);
      expect(logged).toHaveLength(1);
    },
  );
});
