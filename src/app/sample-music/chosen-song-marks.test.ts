import { describe, expect, it } from "vitest";
import { createMemoryStorage } from "../testing/memory-storage";
import { createStorageChosenSongMarks, isSampleSongAlone } from "./chosen-song-marks";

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

  it("tells of every removal, also without a mark, until unsubscribed", () => {
    const { marks } = marksOver();
    const removed: string[] = [];
    const unsubscribe = marks.onRemove((id) => removed.push(id));

    marks.remove("show");
    unsubscribe();
    marks.remove("other");

    expect(removed).toEqual(["show"]);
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

describe("isSampleSongAlone", () => {
  const own = { id: "m", fileName: "m.mp3", durationMs: 1000, mimeType: "audio/mpeg" };
  const sample = { ...own, sampleTrack: "calm" };

  it("holds only while a sample song is the whole music", () => {
    const alone = [[sample], [own], [sample, own], []].map((songs) => isSampleSongAlone({ songs }));

    expect(alone).toEqual([true, false, false, false]);
  });
});
