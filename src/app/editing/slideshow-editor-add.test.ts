import { describe, expect, it } from "vitest";
import { storedPicture } from "../testing/picture-fixtures";
import { setUp } from "./editor-test-harness";

describe("SlideshowEditor, the undo of an adding", () => {
  it("says how many pictures were added and its undo takes them out again", async () => {
    const { editor, toaster, order, storedOrder } = await setUp(["a", "new-1", "b", "new-2"]);

    editor.offerAddUndo(["new-1", "new-2"]);
    expect(toaster.current?.text).toBe("2 Bilder hinzugefügt");
    expect(toaster.current?.action?.label).toBe("Rückgängig");
    toaster.act();

    expect(order()).toEqual(["a", "b"]);
    expect(await storedOrder()).toEqual(["a", "b"]);
  });

  it("takes out only the added pictures still in the slideshow", async () => {
    const { editor, toaster, order } = await setUp(["a", "new-1", "b", "new-2"]);
    editor.offerAddUndo(["new-1", "new-2"]);
    const undo = toaster.current;
    editor.remove("new-1");
    toaster.dismiss();

    undo?.action?.run();

    expect(order()).toEqual(["a", "b"]);
  });

  it("keeps the last picture when the slideshow holds only added ones, and says why", async () => {
    const { editor, toaster, order } = await setUp(["new-1", "new-2"]);

    editor.offerAddUndo(["new-1", "new-2"]);
    toaster.act();

    expect(order()).toEqual(["new-1", "new-2"]);
    expect(toaster.current?.text).toBe("Das letzte Bild bleibt.");
  });

  it("is no longer offered once the screen closes", async () => {
    const { editor, toaster } = await setUp(["a", "new-1"]);
    editor.offerAddUndo(["new-1"]);

    editor.dispose();

    expect(toaster.current).toBeNull();
  });
});

describe("SlideshowEditor, taking in pictures set aside", () => {
  const outcomeLog = () => {
    const ended: string[] = [];
    return {
      ended,
      outcome: { onUndone: () => ended.push("undone"), onKept: () => ended.push("kept") },
    };
  };

  it("adds them as one edit, whose undo takes them out again and says so", async () => {
    const { editor, toaster, order, storedOrder } = await setUp(["a", "b"]);
    const { ended, outcome } = outcomeLog();

    editor.takeIn([storedPicture("s1"), storedPicture("s2")], outcome);
    expect(order()).toHaveLength(4);
    expect(toaster.current?.text).toBe("2 Bilder hinzugefügt");
    toaster.act();

    expect(await storedOrder()).toEqual(["a", "b"]);
    expect(ended).toEqual(["undone"]);
  });

  it("says that they stay once the undo is no longer offered", async () => {
    const { editor, toaster, order } = await setUp(["a", "b"]);
    const { ended, outcome } = outcomeLog();

    editor.takeIn([storedPicture("s1")], outcome);
    expect(ended).toEqual([]);
    toaster.dismiss();

    expect(order()).toHaveLength(3);
    expect(ended).toEqual(["kept"]);
  });
});
