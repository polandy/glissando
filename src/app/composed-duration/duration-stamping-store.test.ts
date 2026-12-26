import { describe, expect, it } from "vitest";
import type { MusicBeats } from "../../beats";
import { SlideshowChangedError } from "../../library/library-store";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import { MemoryLibraryStore } from "../../library/testing/memory-store";
import { stampingComposedDuration } from "./duration-stamping-store";

const SHOW: StoredSlideshow = {
  id: "s1",
  title: "July 2025",
  createdAt: "2025-07-21T00:00:00Z",
  pictures: [
    {
      id: "a",
      capturedAt: "2025-07-01T10:00:00Z",
      fileName: "a.jpg",
      width: 400,
      height: 300,
      colours: { veil: "#404040", accent: "#C0C0C0" },
    },
  ],
  secondsPerPicture: 5,
  songs: [{ id: "m1", fileName: "Sommerwind.mp3", durationMs: 30_000, mimeType: "audio/mpeg" }],
};
const BEATS: MusicBeats = { kind: "beats", beatsMs: [0, 450, 900], beatsPerMinute: 133 };

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  return promise.then(
    () => new Error("expected the promise to reject"),
    (error: unknown) => error,
  );
}

describe("stampingComposedDuration", () => {
  it("refuses an update based on a version older than another window's, and keeps that window's change", async () => {
    const memory = new MemoryLibraryStore();
    const store = stampingComposedDuration(memory);
    await store.saveSlideshow(SHOW);
    const shown = await store.getSlideshow("s1");
    const otherWindow = memory.otherWindow();
    await otherWindow.updateSlideshow({ ...shown, title: "Summer at the lake" });

    const error = await rejection(store.updateSlideshow({ ...shown, secondsPerPicture: 9 }));

    expect(error).toBeInstanceOf(SlideshowChangedError);
    const kept = await store.getSlideshow("s1");
    expect(kept.title).toBe("Summer at the lake");
    expect(kept.secondsPerPicture).toBe(5);
  });

  it("stores an update based on the version before its own restamp when the beats arrive", async () => {
    const store = stampingComposedDuration(new MemoryLibraryStore());
    await store.putMusic("m1", new Blob(["song"]));
    await store.saveSlideshow(SHOW);
    const shown = await store.getSlideshow("s1");
    await store.putMusicBeats("m1", BEATS);

    await store.updateSlideshow({ ...shown, title: "Summer at the lake" });

    const stored = await store.getSlideshow("s1");
    expect(stored.title).toBe("Summer at the lake");
  });
});
