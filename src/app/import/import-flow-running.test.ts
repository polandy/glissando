import { describe, expect, it } from "vitest";
import type { Route } from "../navigation/route";
import { ImportFlow } from "./import-flow";
import { createdFromTheFirst } from "./testing/held-import";
import { CREATED_AT } from "./testing/intake-fixtures";

/** A flow behind which the slideshow of the first of three pictures was made. */
async function createdWhileRunning() {
  const { store, intake, created, release } = await createdFromTheFirst();
  const log: string[] = [];
  const opened: Route[] = [];
  const errors: unknown[] = [];
  const toasted = Promise.withResolvers<string>();
  const flow = new ImportFlow({
    deleteAbandonedMedia: () => log.push("clean up"),
    navigator: { open: (route) => opened.push(route) },
    persistencePrompt: { afterCreate: () => Promise.resolve(false) },
    focusPass: { start: () => log.push("look for focus") },
    analysisPass: { start: () => log.push("analyse music") },
    reportError: (error) => errors.push(error),
    automaticTitle: ({ title }) => Promise.resolve(title),
    toaster: { show: ({ text }) => toasted.resolve(text) },
    readyText: (count) => `ready ${count}`,
    store,
    newId: () => "set-aside-claim",
    now: () => CREATED_AT,
  });
  const releaseAll = () => {
    release("early.jpg");
    release("late.jpg");
  };
  return { flow, intake, store, created, log, opened, errors, releaseAll, toast: toasted.promise };
}

describe("ImportFlow with an import that still runs", () => {
  it.each([true, false])(
    "goes on behind a slideshow made from the library, shown: %s",
    async (show) => {
      const { flow, intake, created, log, opened } = await createdWhileRunning();

      await flow.createdFromLibrary(created, intake, { show, endSaidAlready: () => false });

      expect(opened).toEqual(show ? [{ screen: "slideshow", slideshowId: created.id }] : []);
      expect(flow.running.stateOf(created.id).progress).toEqual({ done: 1, count: 3 });
      // A search now would see the first picture only; the end of the import starts it.
      expect(log).not.toContain("look for focus");
      expect(flow.takePlayPulse(created.id)).toBe(show);
    },
  );

  it("cleans up and looks for focus once the last picture is in", async () => {
    const { flow, intake, store, created, log, errors, releaseAll, toast } =
      await createdWhileRunning();
    await flow.createdFromLibrary(created, intake, { show: true, endSaidAlready: () => false });

    releaseAll();

    expect(await toast).toBe("ready 3");
    await new Promise<void>((resolve) => {
      flow.running.subscribe(() => {
        if (!flow.running.busy) resolve();
      });
    });
    expect((await store.getSlideshow(created.id)).pictures.map((p) => p.fileName)).toEqual([
      "early.jpg",
      "middle.jpg",
      "late.jpg",
    ]);
    expect(log).toEqual(["look for focus", "clean up"]);
    expect(errors).toEqual([]);
  });

  it("opens a slideshow made in the Immich browser with its play pulse", async () => {
    const { flow, opened } = await createdWhileRunning();

    flow.showNew("from-immich");

    expect(opened.at(-1)).toEqual({ screen: "slideshow", slideshowId: "from-immich" });
    expect(flow.takePlayPulse("from-immich")).toBe(true);
  });
});
