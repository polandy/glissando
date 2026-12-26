import { describe, expect, it } from "vitest";
import { SlideshowNotFoundError } from "../../library/library-store";
import type { StoredPicture } from "../../library/stored-slideshow";
import { MemoryLibraryStore } from "../../library/testing/memory-store";
import { FakeScheduler } from "../../ui-kit/testing/fake-scheduler";
import { Toaster } from "../toast/toaster";
import { setUp, stored } from "./editor-test-harness";
import { RemovalUndo } from "./removal-undo";

const REMOVED_AT = new Date("2026-10-08T12:00:00Z");

describe("SlideshowEditor removal batches and slideshows deleted meanwhile", () => {
  it("keeps a removed picture's media from any clean-up until its undo toast is dismissed", async () => {
    const { editor, toaster, mediaSurvivesCleanUp } = await setUp();

    editor.remove("b");
    expect(await mediaSurvivesCleanUp("a")).toBe(true);
    expect(await mediaSurvivesCleanUp("b")).toBe(true);
    toaster.dismiss();

    expect(await mediaSurvivesCleanUp("a")).toBe(true);
    expect(await mediaSurvivesCleanUp("b")).toBe(false);
  });

  it("keeps a removed video slide's clip from any clean-up while it can be undone", async () => {
    const store = new MemoryLibraryStore();
    const tracked: Promise<void>[] = [];
    const undo = new RemovalUndo({
      store,
      toaster: new Toaster(new FakeScheduler()),
      newId: () => "removal-1",
      now: () => REMOVED_AT,
      track: (work) => tracked.push(work()),
      removedText: () => "Bild entfernt",
      undoLabel: () => "Rückgängig",
    });
    const video = { mediaId: "b-clip", sourceMs: 4000, startMs: 0, endMs: 4000 };
    const poster: StoredPicture = {
      id: "b",
      capturedAt: "2025-07-01T10:00:00Z",
      width: 100,
      height: 100,
      fileName: "b.mp4",
      colours: { veil: "#404040", accent: "#C0C0C0" },
      video,
    };
    await store.putPicture("b", { display: new Blob(["poster"]), thumbnail: new Blob(["b"]) });
    await store.putVideo("b-clip", new Blob(["clip"]));

    undo.add({ picture: poster, index: 0 }, () => {});
    await Promise.all(tracked);
    await store.deleteUnreferencedMedia(REMOVED_AT);

    expect(await (await store.pictureBlob("b")).text()).toBe("poster");
    expect(await (await store.videoBlob("b-clip")).text()).toBe("clip");
  });

  it("claims removed media before storing the removal, and releases it after storing the undo", async () => {
    const { editor, toaster, store, mediaSurvivesCleanUp } = await setUp();
    store.calls.length = 0;

    editor.remove("b");
    editor.remove("d");
    toaster.act();
    await editor.settled();

    expect(store.calls).toEqual([
      "claim b",
      "update acd",
      "claim d",
      "update ac",
      "update abcd",
      "release",
    ]);
    expect(await mediaSurvivesCleanUp("d")).toBe(true);
  });

  it("releases removed media when another toast replaces the undo toast", async () => {
    const { editor, toaster, mediaSurvivesCleanUp } = await setUp();
    editor.remove("b");

    toaster.show({ text: "Etwas anderes", tone: "info" });

    expect(await mediaSurvivesCleanUp("a")).toBe(true);
    expect(await mediaSurvivesCleanUp("b")).toBe(false);
  });

  it("releases removed media when the screen closes", async () => {
    const { editor, mediaSurvivesCleanUp } = await setUp();
    editor.remove("b");

    editor.dispose();

    expect(await mediaSurvivesCleanUp("a")).toBe(true);
    expect(await mediaSurvivesCleanUp("b")).toBe(false);
  });

  it("ends the removal batch on a move, so an undo never restores at shifted positions", async () => {
    const { editor, toaster, order, storedOrder, mediaSurvivesCleanUp } = await setUp();
    editor.remove("b");

    editor.moveGroup(["d"], 0);

    expect(order()).toEqual(["d", "a", "c"]);
    expect(toaster.current).toBeNull();
    expect(await mediaSurvivesCleanUp("b")).toBe(false);
    editor.remove("c");
    expect(toaster.current?.text).toBe("Bild entfernt");
    toaster.act();
    expect(order()).toEqual(["d", "a", "c"]);
    expect(await storedOrder()).toEqual(["d", "a", "c"]);
  });

  it("reports a slideshow deleted meanwhile as gone, once, without bringing it back", async () => {
    const { editor, store, toaster, errors, goneCount } = await setUp();
    await store.saveSlideshow({ ...stored(["x"]), id: "other" });
    await store.deleteSlideshow("show");

    editor.rename("Neu");
    editor.remove("b");
    await editor.settled();

    expect(errors).toEqual([]);
    expect(goneCount()).toBe(1);
    expect(toaster.current).toBeNull();
    expect((await store.listSlideshows()).map((listed) => listed.id)).toEqual(["other"]);
    expect(await rejectionOf(store.getSlideshow("show"))).toBeInstanceOf(SlideshowNotFoundError);
  });
});

async function rejectionOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("expected the promise to reject");
}
