import { describe, expect, it } from "vitest";
import { LastPictureError } from "../../library/slideshow-edits";
import { FakeScheduler } from "../../ui-kit/testing/fake-scheduler";
import { Toaster } from "../toast/toaster";
import { AddUndo } from "./add-undo";

function offerUndo(takeOut: () => void) {
  const toaster = new Toaster(new FakeScheduler());
  const outcomes: string[] = [];
  const undo = new AddUndo({
    toaster,
    undoLabel: () => "Undo",
    addedText: (count) => `${count} added`,
    lastPictureText: () => "One picture must stay",
    takeOut,
  });
  undo.offer(["a"], {
    onUndone: () => outcomes.push("undone"),
    onKept: () => outcomes.push("kept"),
  });
  return { toaster, outcomes };
}

describe("AddUndo", () => {
  it("tells that the pictures were kept, once, when taking them out would leave none", () => {
    const { toaster, outcomes } = offerUndo(() => {
      throw new LastPictureError("show");
    });

    toaster.act();

    expect(outcomes).toEqual(["kept"]);
    expect(toaster.current?.text).toBe("One picture must stay");
  });

  it("tells that the pictures are out again after the undo", () => {
    const { toaster, outcomes } = offerUndo(() => {});

    toaster.act();

    expect(outcomes).toEqual(["undone"]);
  });
});
