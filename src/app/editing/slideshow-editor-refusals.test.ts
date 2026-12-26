import { describe, expect, it } from "vitest";
import { SlideshowChangedError } from "../../server-library/server-slideshow-store";
import { ServerLibraryUnavailableError } from "../../server-library/server-library-client";
import { serverStoreHarness } from "../../server-library/testing/server-store-harness";
import type { EditRefusal } from "./edit-refusal";
import { EditSaver } from "./edit-saver";
import { setUp, stored } from "./editor-test-harness";

describe("SlideshowEditor, an edit the server refuses", () => {
  it("shows the server's current version when the slideshow changed on another device", async () => {
    const { editor, store, order, refused, errors } = await setUp();
    const current = { ...stored(["a", "b", "x"]), title: "Edited elsewhere" };
    store.refusals.push(new SlideshowChangedError(current));
    const shown: string[][] = [];
    editor.subscribe((slideshow) => shown.push(slideshow.pictures.map(({ id }) => id)));

    editor.remove("d");
    await editor.settled();

    expect(order()).toEqual(["a", "b", "x"]);
    expect(editor.slideshow.title).toBe("Edited elsewhere");
    expect(shown.at(-1)).toEqual(["a", "b", "x"]);
    expect(refused).toEqual(["changed"]);
    expect(errors).toEqual([]);
  });

  it("keeps the last saved version when the server is not answering", async () => {
    const { editor, store, order, refused, errors } = await setUp();
    editor.remove("d");
    await editor.settled();
    store.refusals.push(new ServerLibraryUnavailableError("the edit"));

    editor.remove("c");
    await editor.settled();

    expect(order()).toEqual(["a", "b", "c"]);
    expect(refused).toEqual(["unavailable"]);
    expect(errors).toEqual([]);
  });
});

describe("EditSaver, edits queued before a refusal", () => {
  it("drops edits queued before a refusal, and keeps the other device's change on the server", async () => {
    const { store, seed, editElsewhere, secondsPerPictureOnServer, titleOnServer } =
      serverStoreHarness();
    const seeded = await seed();
    const shown = await store.getSlideshow(seeded.id);
    await editElsewhere({ ...seeded, secondsPerPicture: 9 });
    const refused: EditRefusal[] = [];
    const errors: unknown[] = [];
    const saver = new EditSaver(shown, {
      store,
      onError: (error) => errors.push(error),
      onGone: () => errors.push("gone"),
      onRefused: (_current, reason) => refused.push(reason),
    });

    saver.save({ ...shown, title: "S" });
    saver.save({ ...shown, title: "Su" });
    await saver.settled();

    expect(refused).toEqual(["changed"]);
    expect(errors).toEqual([]);
    expect(await titleOnServer(seeded.id)).toBe(seeded.title);
    expect(await secondsPerPictureOnServer(seeded.id)).toBe(9);
  });

  it("drops edits queued behind one the server did not answer, and shows the last saved version", async () => {
    const { editor, store, order, refused, errors } = await setUp();
    store.refusals.push(new ServerLibraryUnavailableError("the edit"));

    editor.remove("d");
    editor.remove("c");
    await editor.settled();

    expect(order()).toEqual(["a", "b", "c", "d"]);
    expect(editor.slideshow.pictures.map(({ id }) => id)).toEqual(["a", "b", "c", "d"]);
    expect(refused).toEqual(["unavailable"]);
    expect(errors).toEqual([]);
  });
});
