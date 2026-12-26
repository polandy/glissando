import { describe, expect, it } from "vitest";
import { SlideshowNotFoundError } from "../../library/library-store";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import { MemoryLibraryStore } from "../../library/testing/memory-store";
import { FakeScheduler } from "../../ui-kit/testing/fake-scheduler";
import { Toaster } from "../toast/toaster";
import { START_ROUTE } from "../navigation/route";
import { LibraryCardActions } from "./library-card-actions";
import { createStorageChosenSongMarks } from "../sample-music/chosen-song-marks";
import { createMemoryStorage } from "../testing/memory-storage";

const SHOW: StoredSlideshow = {
  id: "show",
  title: "Juli 2025",
  createdAt: "2025-07-02T00:00:00Z",
  pictures: [
    {
      id: "a",
      capturedAt: "2025-07-01T10:00:00Z",
      width: 100,
      height: 100,
      fileName: "a.jpg",
      colours: { veil: "#404040", accent: "#C0C0C0" },
    },
  ],
  songs: [],
  secondsPerPicture: 5,
};

async function setUp() {
  const toaster = new Toaster(new FakeScheduler());
  const store = new MemoryLibraryStore();
  await store.saveSlideshow(SHOW);
  const log = {
    changes: 0,
    hidden: [] as string[],
    restored: [] as string[],
    setAsideForgotten: [] as string[],
    importsEnded: [] as string[],
    cutOffForgotten: [] as string[],
    linksForgotten: [] as string[],
    errors: [] as unknown[],
  };
  const chosenSongMarks = createStorageChosenSongMarks(createMemoryStorage(), () => {});
  const actions = new LibraryCardActions({
    chosenSongMarks,
    setAside: {
      forget: (id) => Promise.resolve(void log.setAsideForgotten.push(id)),
    },
    runningImports: {
      forget: (id) => Promise.resolve(void log.importsEnded.push(id)),
    },
    cutOffImports: { forget: (id) => log.cutOffForgotten.push(id) },
    deviceLinks: { forget: (id) => Promise.resolve(void log.linksForgotten.push(id)) },
    store,
    toaster,
    startRoute: START_ROUTE,
    newId: () => "copy-id",
    now: () => new Date("2025-08-01T00:00:00Z"),
    automaticTitle: () => "Automatic",
    copyTitle: (title) => `${title} copy`,
    duplicatedText: (title) => `Duplicated as ${title}`,
    deletedText: () => "Slideshow deleted",
    undoLabel: () => "Undo",
    onChanged: () => (log.changes += 1),
    onError: (error) => log.errors.push(error),
  });
  return { actions, store, toaster, log, chosenSongMarks };
}

const titles = async (store: MemoryLibraryStore) =>
  (await store.listSlideshows()).map((show) => show.title);

describe("LibraryCardActions, the mark on a suggested song", () => {
  it("forgets the mark of a deleted slideshow", async () => {
    const { actions, toaster, chosenSongMarks } = await setUp();
    chosenSongMarks.add("show");

    actions.remove("show", { hide: () => {}, restore: () => {} });
    toaster.dismiss();
    await actions.settled();

    expect(chosenSongMarks.has("show")).toBe(false);
  });
});

describe("LibraryCardActions, the import that was cut off", () => {
  it("forgets that of a deleted slideshow, not before the undo has gone", async () => {
    const { actions, toaster, log } = await setUp();

    actions.remove("show", { hide: () => {}, restore: () => {} });
    expect(log.cutOffForgotten).toEqual([]);
    toaster.dismiss();
    await actions.settled();

    expect(log.cutOffForgotten).toEqual(["show"]);
  });
});

describe("LibraryCardActions, the link of a slideshow on this device", () => {
  it("turns it off with the deletion, not while that can be undone", async () => {
    const { actions, toaster, log } = await setUp();

    actions.remove("show", { hide: () => {}, restore: () => {} });
    expect(log.linksForgotten).toEqual([]);
    toaster.dismiss();
    await actions.settled();

    expect(log.linksForgotten).toEqual(["show"]);
  });
});

describe("LibraryCardActions, the pictures an import set aside", () => {
  it("forgets those of a deleted slideshow", async () => {
    const { actions, toaster, log } = await setUp();

    actions.remove("show", { hide: () => {}, restore: () => {} });
    expect(log.setAsideForgotten).toEqual([]);
    toaster.dismiss();
    await actions.settled();

    expect(log.setAsideForgotten).toEqual(["show"]);
  });
});

describe("LibraryCardActions, the import still running", () => {
  it("ends with the deletion of its slideshow, not while that can be undone", async () => {
    const { actions, toaster, log } = await setUp();

    actions.remove("show", { hide: () => {}, restore: () => {} });
    expect(log.importsEnded).toEqual([]);
    toaster.dismiss();
    await actions.settled();

    expect(log.importsEnded).toEqual(["show"]);
  });
});

describe("LibraryCardActions", () => {
  it("renames a slideshow and tells the screen to reload", async () => {
    const { actions, store, log } = await setUp();

    await actions.rename("show", "  Lisbon  ");

    expect(await titles(store)).toEqual(["Lisbon"]);
    expect(log.changes).toBe(1);
  });

  it("gives an emptied title the automatic one", async () => {
    const { actions, store } = await setUp();

    await actions.rename("show", "   ");

    expect(await titles(store)).toEqual(["Automatic"]);
  });

  it("duplicates a slideshow under a copy title and says so", async () => {
    const { actions, store, toaster, log } = await setUp();

    await actions.duplicate("show");

    const copy = await store.getSlideshow("copy-id");
    expect(copy.title).toBe("Juli 2025 copy");
    expect(copy.createdAt).toBe("2025-08-01T00:00:00.000Z");
    expect(copy.pictures).toEqual(SHOW.pictures);
    expect(toaster.current?.text).toBe("Duplicated as Juli 2025 copy");
    expect(log.changes).toBe(1);
  });

  it("keeps the slideshow stored while its undo toast shows, and deletes it once the toast is dismissed", async () => {
    const { actions, store, toaster } = await setUp();
    const hidden: string[] = [];

    actions.remove("show", { hide: (id) => hidden.push(id), restore: () => {} });

    expect(hidden).toEqual(["show"]);
    expect(toaster.current?.text).toBe("Slideshow deleted");
    expect(toaster.current?.action?.label).toBe("Undo");
    expect(await titles(store)).toEqual(["Juli 2025"]);
    toaster.dismiss();
    await actions.settled();
    expect(await titles(store)).toEqual([]);
  });

  it("brings the card back and deletes nothing when the delete is undone", async () => {
    const { actions, store, toaster } = await setUp();
    const restored: string[] = [];
    actions.remove("show", { hide: () => {}, restore: (id) => restored.push(id) });

    toaster.act();
    await actions.settled();

    expect(restored).toEqual(["show"]);
    expect(await titles(store)).toEqual(["Juli 2025"]);
  });

  it("makes a delete final when another toast replaces its toast", async () => {
    const { actions, store, toaster } = await setUp();
    actions.remove("show", { hide: () => {}, restore: () => {} });

    toaster.show({ text: "Other", tone: "info" });
    await actions.settled();

    expect(await titles(store)).toEqual([]);
  });

  it("makes a delete final when the library is left", async () => {
    const { actions, store, toaster } = await setUp();
    actions.remove("show", { hide: () => {}, restore: () => {} });

    toaster.follow({ screen: "settings" });
    await actions.settled();

    expect(toaster.current).toBeNull();
    expect(await titles(store)).toEqual([]);
  });

  it("counts a slideshow deleted elsewhere as deleted", async () => {
    const { actions, store, toaster, log } = await setUp();
    actions.remove("show", { hide: () => {}, restore: () => {} });
    await store.deleteSlideshow("show");

    toaster.dismiss();
    await actions.settled();

    expect(log.errors).toEqual([]);
    await expect(store.getSlideshow("show")).rejects.toBeInstanceOf(SlideshowNotFoundError);
  });
});
