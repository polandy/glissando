import { describe, expect, it } from "vitest";
import { addPictures } from "../../library/slideshow-edits";
import { storedPicture } from "../testing/picture-fixtures";
import { setUp } from "./editor-test-harness";

describe("SlideshowEditor", () => {
  it("removes a picture at once, stores it, and offers an undo in a toast", async () => {
    const { editor, toaster, order, storedOrder } = await setUp();

    editor.remove("b");

    expect(order()).toEqual(["a", "c", "d"]);
    expect(await storedOrder()).toEqual(["a", "c", "d"]);
    expect(toaster.current?.text).toBe("Bild entfernt");
    expect(toaster.current?.action?.label).toBe("Rückgängig");
  });

  it("counts removals made while their toast is shown, and one undo restores them all", async () => {
    const { editor, toaster, order, storedOrder } = await setUp();

    editor.remove("b");
    editor.remove("d");
    editor.remove("a");

    expect(toaster.current?.text).toBe("3 Bilder entfernt");
    toaster.act();
    expect(order()).toEqual(["a", "b", "c", "d"]);
    expect(await storedOrder()).toEqual(["a", "b", "c", "d"]);
  });

  it("starts a new count once the removal toast has gone", async () => {
    const { editor, toaster, order } = await setUp();
    editor.remove("b");
    toaster.dismiss();

    editor.remove("c");
    expect(toaster.current?.text).toBe("Bild entfernt");
    toaster.act();

    expect(order()).toEqual(["a", "c", "d"]);
  });

  it("starts a new count when another toast replaced the removal toast", async () => {
    const { editor, toaster } = await setUp();
    editor.remove("b");
    toaster.show({ text: "Etwas anderes", tone: "info" });

    editor.remove("c");

    expect(toaster.current?.text).toBe("Bild entfernt");
  });

  it("keeps the last picture and explains in a toast how to discard the slideshow", async () => {
    const { editor, toaster, order, storedOrder } = await setUp(["a"]);

    editor.remove("a");

    expect(order()).toEqual(["a"]);
    expect(await storedOrder()).toEqual(["a"]);
    expect(toaster.current?.text).toBe("Das letzte Bild bleibt.");
    expect(toaster.current?.action).toBeUndefined();
  });

  it("moves a group contiguous to the drop slot, stores it and marks the order as own", async () => {
    const { editor, store, order, storedOrder } = await setUp();

    editor.moveGroup(["d"], 0);

    expect(order()).toEqual(["d", "a", "b", "c"]);
    expect(await storedOrder()).toEqual(["d", "a", "b", "c"]);
    expect((await store.getSlideshow("show")).ownOrder).toBe(true);
  });

  it("moves several pictures together, contiguous at the drop slot", async () => {
    const { editor, order } = await setUp();

    editor.moveGroup(["b", "d"], 0);

    expect(order()).toEqual(["b", "d", "a", "c"]);
  });

  it("shifts a single picture by an offset, clamped to the ends, like the old move", async () => {
    const { editor, order } = await setUp();

    editor.shiftGroup(["a"], 1);

    expect(order()).toEqual(["b", "a", "c", "d"]);
  });

  it("gathers a scattered group and then shifts the block as one on the next shift", async () => {
    const { editor, order } = await setUp();

    editor.shiftGroup(["a", "c"], 1);
    expect(order()).toEqual(["b", "a", "c", "d"]);

    editor.shiftGroup(["a", "c"], 1);
    expect(order()).toEqual(["b", "d", "a", "c"]);
  });

  it("removes a selection together, stores it and offers one undo for all of them", async () => {
    const { editor, toaster, order, storedOrder } = await setUp();

    editor.removeGroup(["b", "d"]);

    expect(order()).toEqual(["a", "c"]);
    expect(await storedOrder()).toEqual(["a", "c"]);
    expect(toaster.current?.text).toBe("2 Bilder entfernt");
  });

  it("keeps at least one picture of a selection and explains in a toast", async () => {
    const { editor, toaster, order } = await setUp(["a", "b"]);

    editor.removeGroup(["a", "b"]);

    expect(order()).toEqual(["a", "b"]);
    expect(toaster.current?.text).toBe("Mindestens ein Bild bleibt.");
    expect(toaster.current?.action).toBeUndefined();
  });

  it("removing a selection of one keeps the single-picture text for the last picture", async () => {
    const { editor, toaster, order } = await setUp(["a"]);

    editor.removeGroup(["a"]);

    expect(order()).toEqual(["a"]);
    expect(toaster.current?.text).toBe("Das letzte Bild bleibt.");
  });

  it("undoing the removal of a scattered selection restores every picture to its own place", async () => {
    const { editor, toaster, order } = await setUp(["a", "b", "c", "d", "e"]);

    editor.removeGroup(["b", "d"]);
    toaster.act();

    expect(order()).toEqual(["a", "b", "c", "d", "e"]);
  });

  it("renames the slideshow; an empty title falls back to the automatic one", async () => {
    const { editor, storedTitle } = await setUp();

    editor.rename("Sommer am See");
    expect(await storedTitle()).toBe("Sommer am See");
    editor.rename("  ");
    expect(await storedTitle()).toBe("Juli 2025");
  });

  it("tells its listeners about every edit", async () => {
    const { editor } = await setUp();
    const seen: string[][] = [];
    editor.subscribe((slideshow) => seen.push(slideshow.pictures.map((picture) => picture.id)));

    editor.moveGroup(["a"], 2);
    editor.remove("c");

    expect(seen).toEqual([
      ["b", "a", "c", "d"],
      ["b", "a", "d"],
    ]);
  });

  it("adopts a restamped length without saving, and drops the approximate marker", async () => {
    const { editor } = await setUp();
    const shown: (number | undefined)[] = [];
    editor.subscribe((slideshow) => shown.push(slideshow.durationMs));
    editor.adoptDurationStamp({
      ...editor.slideshow,
      durationMs: 98000,
      durationApproximate: true,
    });
    editor.adoptDurationStamp({
      ...editor.slideshow,
      durationApproximate: undefined as never,
      durationMs: 111000,
    });

    expect(editor.slideshow.durationMs).toBe(111000);
    expect(editor.slideshow.durationApproximate).toBeUndefined();
    editor.adoptDurationStamp(editor.slideshow);
    expect(shown).toEqual([98000, 111000]);
  });

  it("takes over pictures added behind it, so a later save keeps them", async () => {
    const { editor, order, storedOrder } = await setUp();
    const added = { ...storedPicture("z"), capturedAt: "2030-01-01T10:00:00Z" };
    const saving: boolean[] = [];
    editor.subscribeSaving((isSaving) => saving.push(isSaving));

    editor.takeOver((shown) => addPictures(shown, [added], "atEnd"));

    expect(order()).toEqual(["a", "b", "c", "d", "z"]);
    expect(saving).toEqual([]);
    editor.remove("b");
    expect(await storedOrder()).toEqual(["a", "c", "d", "z"]);
  });

  it("saves again what it takes over while an older version is still being stored", async () => {
    const { editor, storedOrder } = await setUp();
    const added = { ...storedPicture("z"), capturedAt: "2030-01-01T10:00:00Z" };

    editor.remove("b");
    editor.takeOver((shown) => addPictures(shown, [added], "atEnd"));

    expect(await storedOrder()).toEqual(["a", "c", "d", "z"]);
  });

  it("reports saving from the first edit until every edit made so far is stored", async () => {
    const { editor } = await setUp();
    const saving: boolean[] = [];
    editor.subscribeSaving((isSaving) => saving.push(isSaving));

    editor.rename("Sommer am See");
    editor.shiftGroup(["a"], 1);

    expect(saving).toEqual([true]);
    await editor.settled();
    expect(saving).toEqual([true, false]);
  });

  it("reports a failed save instead of swallowing it", async () => {
    const { editor, store, errors } = await setUp();
    const failure = new Error("disk full");
    store.updateSlideshow = () => Promise.reject(failure);

    editor.rename("Neu");
    await editor.settled();

    expect(errors).toEqual([failure]);
  });

  it("dismisses its undo toast when the screen closes, leaving other toasts alone", async () => {
    const { editor, toaster } = await setUp();
    editor.remove("a");
    editor.dispose();
    expect(toaster.current).toBeNull();

    toaster.show({ text: "Diashow gelöscht", tone: "info" });
    editor.dispose();
    expect(toaster.current?.text).toBe("Diashow gelöscht");
  });
});
