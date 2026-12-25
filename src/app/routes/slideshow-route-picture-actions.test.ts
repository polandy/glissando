import { describe, expect, it } from "vitest";
import type { SlideshowEditor } from "../editing/slideshow-editor";
import { slideshowRoutePictureActions } from "./slideshow-route-picture-actions";

describe("slideshowRoutePictureActions", () => {
  it("tells which pictures the user moved, and only those", () => {
    const moved: (readonly string[])[] = [];
    const calls: string[] = [];
    const editor = {
      shiftGroup: () => calls.push("shift"),
      moveGroup: () => calls.push("move"),
      removeGroup: () => calls.push("remove"),
      shuffle: () => calls.push("shuffle"),
    } as unknown as SlideshowEditor;
    const actions = slideshowRoutePictureActions(
      () => editor,
      (ids) => moved.push(ids),
    );

    actions.onShiftGroup(["a"], 1);
    actions.onMoveGroup(["b", "c"], 0);
    actions.onRemoveGroup(["d"]);
    actions.onShuffle();

    expect(moved).toEqual([["a"], ["b", "c"]]);
    expect(calls).toEqual(["shift", "move", "remove", "shuffle"]);
  });
});
