import { describe, expect, it } from "vitest";
import { MemoryLibraryStore } from "../../library/testing/memory-store";
import { FakeScheduler } from "../../ui-kit/testing/fake-scheduler";
import { stored } from "../editing/editor-test-harness";
import { createTranslator } from "../i18n/translator";
import { Toaster } from "../toast/toaster";
import { createScreenEditor } from "./screen-editor";

describe("a device slideshow's screen, edited in another window meanwhile", () => {
  it("refuses the edit, shows the version the other window saved and says so", async () => {
    const store = new MemoryLibraryStore();
    await store.saveSlideshow(stored(["a", "b", "c", "d"]));
    const shown = await store.getSlideshow("show");
    const otherWindow = store.otherWindow();
    await otherWindow.updateSlideshow({ ...shown, title: "Summer at the lake" });
    const toaster = new Toaster(new FakeScheduler());
    const errors: unknown[] = [];
    const editor = createScreenEditor(
      shown,
      {
        store,
        focusOf: () => undefined,
        toaster,
        newId: () => "claim",
        now: () => new Date("2026-12-26T12:00:00Z"),
        random: () => 0,
        chosenSongMarks: { remove: () => {} },
        onError: (error) => errors.push(error),
        onGone: () => errors.push("gone"),
      },
      createTranslator("en"),
    );

    editor.rename("Mine");
    await editor.settled();

    expect(editor.slideshow.title).toBe("Summer at the lake");
    expect((await store.getSlideshow("show")).title).toBe("Summer at the lake");
    expect(toaster.current?.text).toBe(
      "Changed in another window or on another device. Showing the latest version.",
    );
    expect(errors).toEqual([]);
  });
});
