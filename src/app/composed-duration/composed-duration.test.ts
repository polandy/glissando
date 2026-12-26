import { describe, expect, it } from "vitest";
import { NO_BEATS, type MusicBeats } from "../../beats";
import { slideshowDurationMs } from "../../compose";
import { composeSlideshow } from "../../compose/compose-slideshow";
import { NO_SONG_LOUDNESS } from "../../compose/song-loudness";
import type { PictureFocus } from "../../library/picture-focus";
import type { StoredPicture, StoredSlideshow } from "../../library/stored-slideshow";
import { MemoryLibraryStore } from "../../library/testing/memory-store";
import { slideshowDetails, slideshowSummary } from "../library-views/library-views";
import { slideshowTimes } from "../music-editor/slideshow-times";
import { shareSummary } from "../share-link/share-summary";
import { createTranslator } from "../i18n/translator";
import { stampingComposedDuration } from "./duration-stamping-store";
import { storedSongsAnalysis, withComposedDuration } from "./stamp-duration";

function picture(id: string): StoredPicture {
  return {
    id,
    capturedAt: "2025-07-01T10:00:00Z",
    fileName: `${id}.jpg`,
    width: 400,
    height: 300,
    colours: { veil: "#404040", accent: "#C0C0C0" },
  };
}

const SHOW: StoredSlideshow = {
  id: "s1",
  title: "July 2025",
  createdAt: "2025-07-21T00:00:00Z",
  pictures: [picture("a"), picture("b"), picture("c")],
  secondsPerPicture: 5,
  pictureLength: "seconds",
  songs: [{ id: "m1", fileName: "Sommerwind.mp3", durationMs: 30_000, mimeType: "audio/mpeg" }],
};
/** Beats that pull each 5 s picture onto a beat of a 450 ms grid. */
const BEATS: MusicBeats = {
  kind: "beats",
  beatsMs: Array.from({ length: 80 }, (_, n) => n * 450),
  beatsPerMinute: 133,
};
const SOURCES = {
  picture: (id: string) => id,
  music: (id: string) => id,
  video: (id: string) => id,
};
const NO_FOCUS: ReadonlyMap<string, PictureFocus> = new Map();
const MS = 1000;
const english = createTranslator("en");
const thumbnails = () => "";

describe("one total duration everywhere", () => {
  it("shows the player's duration on card, play button, share sheet and editor once the beats are found", async () => {
    const store = stampingComposedDuration(new MemoryLibraryStore());
    await store.putMusic("m1", new Blob(["song"]));
    await store.saveSlideshow(SHOW);
    await store.putMusicBeats("m1", BEATS);
    const stored = await store.getSlideshow("s1");

    const played = composeSlideshow(
      stored,
      SOURCES,
      NO_FOCUS,
      new Map([["m1", BEATS]]),
      NO_SONG_LOUDNESS,
      "en",
    ).slides.reduce((sum, slide) => sum + slide.durationMs, 0);
    const edited = slideshowTimes(stored, new Map([["m1", { kind: "known", beats: BEATS }]]));
    const card = slideshowSummary(stored, thumbnails);
    const button = slideshowDetails(stored, thumbnails, "en");

    expect(played).not.toBe(slideshowDurationMs(SHOW));
    expect(edited.slideshowMs).toBe(played);
    expect(card.durationSeconds * MS).toBe(played);
    expect(button.durationSeconds * MS).toBe(played);
    expect(card.durationApproximate).toBe(false);
    expect(shareSummary(english, card)).toContain(`· ${english.formatDuration(played / MS)} ·`);
  });

  it("marks the duration approximate until the beats are found", async () => {
    const store = stampingComposedDuration(new MemoryLibraryStore());
    await store.putMusic("m1", new Blob(["song"]));
    await store.saveSlideshow(SHOW);

    const before = slideshowSummary(await store.getSlideshow("s1"), thumbnails);
    expect(before.durationApproximate).toBe(true);
    expect(shareSummary(english, before)).toContain("· ca. 0:15 ·");

    await store.putMusicBeats("m1", NO_BEATS);
    expect(slideshowSummary(await store.getSlideshow("s1"), thumbnails).durationApproximate).toBe(
      false,
    );
  });

  it("restamps a slideshow when an edit changes its length", async () => {
    const store = stampingComposedDuration(new MemoryLibraryStore());
    await store.saveSlideshow({ ...SHOW, songs: [], secondsPerPicture: 5 });

    const edited = await store.updateSlideshowWith("s1", (current) => ({
      ...current,
      secondsPerPicture: 10,
    }));

    expect(edited.durationMs).toBe(30_000);
    expect(edited.durationApproximate).toBeUndefined();
  });

  it("starts an edit's write in the call that made it, and stamps the length after", async () => {
    const inner = new MemoryLibraryStore();
    const store = stampingComposedDuration(inner);
    await store.putMusic("m1", new Blob(["song"]));
    await store.putMusicBeats("m1", BEATS);
    await store.saveSlideshow(SHOW);
    const writes: string[] = [];
    const write = inner.updateSlideshow.bind(inner);
    inner.updateSlideshow = (slideshow) => {
      writes.push(slideshow.id);
      return write(slideshow);
    };

    const updated = store.updateSlideshow({ ...SHOW, title: "Summer", secondsPerPicture: 10 });
    expect(writes).toEqual(["s1"]);
    await updated;

    const stored = await store.getSlideshow("s1");
    expect(stored.title).toBe("Summer");
    expect(stored.durationMs).toBe(
      withComposedDuration(
        { ...SHOW, secondsPerPicture: 10 },
        await storedSongsAnalysis(inner, ["m1"]),
      ).durationMs,
    );
    expect(stored.durationApproximate).toBeUndefined();
  });

  it("estimates a record stored before the duration was stamped, approximately with music", () => {
    const old = slideshowSummary(SHOW, thumbnails);
    const plain = slideshowSummary({ ...SHOW, songs: [] }, thumbnails);

    expect(old.durationApproximate).toBe(true);
    expect(plain.durationApproximate).toBe(false);
  });

  it("uses the stored beats of a song an edit adds", async () => {
    const store = stampingComposedDuration(new MemoryLibraryStore());
    await store.putMusic("m1", new Blob(["song"]));
    await store.saveSlideshow({ ...SHOW, songs: [] });
    await store.saveSlideshow({ ...SHOW, id: "other" });
    await store.putMusicBeats("m1", BEATS);

    const edited = await store.updateSlideshowWith("s1", (current) => ({
      ...current,
      songs: SHOW.songs,
    }));

    expect(edited.durationApproximate).toBeUndefined();
    expect(edited.durationMs).toBe((await store.getSlideshow("other")).durationMs);
  });
});
