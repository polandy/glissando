import { describe, expect, it } from "vitest";
import { MemoryLibraryStore } from "../../library/testing/memory-store";
import type { Route } from "../navigation/route";
import { ImportFlow } from "./import-flow";
import type { ImportSession } from "./import-session";
import { CREATED_AT, pictureFile, sessionWith } from "./testing/import-session-fixtures";

/** A flow whose slideshow was created from the first of two pictures, the second still held. */
async function createdWhileRunning() {
  const store = new MemoryLibraryStore();
  const held = Promise.withResolvers<undefined>();
  const { session } = sessionWith(store, {
    decode: async (file) => {
      if (file.name === "late.jpg") await held.promise;
      const blob = new Blob([file.name]);
      return { width: 300, height: 200, display: blob, thumbnail: blob };
    },
  });
  const log: string[] = [];
  const opened: Route[] = [];
  const errors: unknown[] = [];
  const toasted = Promise.withResolvers<string>();
  const flow = new ImportFlow<ImportSession>({
    newImportSession: () => session,
    deleteAbandonedMedia: () => log.push("clean up"),
    navigator: { open: (route) => opened.push(route), back: () => {} },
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
  flow.open();
  session.addPictures([
    pictureFile("first.jpg", "2025-07-01T10:00:00Z"),
    pictureFile("late.jpg", "2025-07-02T10:00:00Z"),
  ]);
  await new Promise<void>((resolve) => {
    session.pictures.subscribe(({ pictures }) => {
      if (pictures.length > 0) resolve();
    });
  });
  const created = await session.create("en");
  await flow.created(created);
  const release = () => held.resolve(undefined);
  return { flow, session, store, created, log, opened, errors, release, toast: toasted.promise };
}

describe("ImportFlow with an import that still runs", () => {
  it("opens the slideshow and frees the import screen while the import goes on", async () => {
    const { flow, created, log, opened } = await createdWhileRunning();

    expect(opened.at(-1)).toEqual({ screen: "slideshow", slideshowId: created.id });
    expect(flow.session).toBeNull();
    expect(flow.running.stateOf(created.id).progress).toEqual({ done: 1, count: 2 });
    expect(log).toEqual(["look for focus", "analyse music"]);
  });

  it("cleans up and looks for focus again once the last picture is in", async () => {
    const { flow, store, created, log, errors, release, toast } = await createdWhileRunning();

    release();

    expect(await toast).toBe("ready 2");
    await new Promise<void>((resolve) => {
      flow.running.subscribe(() => {
        if (!flow.running.busy) resolve();
      });
    });
    expect((await store.getSlideshow(created.id)).pictures.map((p) => p.fileName)).toEqual([
      "first.jpg",
      "late.jpg",
    ]);
    expect(log).toEqual(["look for focus", "analyse music", "look for focus", "clean up"]);
    expect(errors).toEqual([]);
  });

  it.each([true, false])(
    "goes on behind a slideshow made from the library, shown: %s",
    async (show) => {
      const { flow, session, created, log, opened } = await createdWhileRunning();
      const before = opened.length;
      log.length = 0;
      const wizard = flow.ensureSession();
      const slideshow = { ...created, id: "made" };

      await flow.createdFromLibrary(slideshow, session.intake, {
        show,
        endSaidAlready: () => false,
      });

      expect(opened.slice(before)).toEqual(
        show ? [{ screen: "slideshow", slideshowId: "made" }] : [],
      );
      expect(flow.running.stateOf("made").progress).toEqual({ done: 1, count: 2 });
      // A search now would see the first picture only; the end of the import starts it.
      expect(log).not.toContain("look for focus");
      expect(flow.takePlayPulse("made")).toBe(show);
      expect(flow.session).toBe(wizard);
    },
  );

  it("opens the Immich browser over the import screen, for the preferred home", async () => {
    const { flow, session, opened } = await createdWhileRunning();
    await session.discard();

    flow.openImmich("server");

    expect(session.choices.current().home).toBe("server");
    expect(opened.slice(-2)).toEqual([
      { screen: "import", step: "pictures" },
      { screen: "immich", opened: null, slideshowId: null },
    ]);
  });
});
