import { describe, expect, it } from "vitest";
import { MemoryLibraryStore } from "../../library/testing/memory-store";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import { DOM_EXCEPTION } from "../../dom-exception/dom-exception";
import { FakeScheduler } from "../../ui-kit/testing/fake-scheduler";
import type { AfterCreation } from "../import/import-flow";
import type { PictureIntake } from "../import/picture-intake";
import { fileNames } from "../import/testing/held-import";
import { CREATED_AT, pictureFile, sessionWith } from "../import/testing/import-session-fixtures";
import { START_ROUTE, type Route } from "../navigation/route";
import { Toaster } from "../toast/toaster";
import { NewSlideshowFlow } from "./new-slideshow-flow";
import type { NewSlideshowState } from "./new-slideshow-state";

const FILES_ONLY = { folder: false, immich: false };
const FIRST = pictureFile("first.jpg", "2025-07-02T10:00:00Z");
const SECOND = pictureFile("second.jpg", "2025-07-01T10:00:00Z");
const textFile = (name: string) => new File(["notes"], name, { type: "text/plain" });

class FullStore extends MemoryLibraryStore {
  override putPicture(): Promise<void> {
    return Promise.reject(new DOMException("full", DOM_EXCEPTION.quotaExceeded));
  }
}

class BrokenStore extends MemoryLibraryStore {
  readonly failure = new Error("the slideshow store is broken");
  override saveSlideshow(): Promise<void> {
    return Promise.reject(this.failure);
  }
}

/** A flow over real imports; the pictures named in `held` are decoded once released. */
function setUp({
  store = new MemoryLibraryStore(),
  held = [],
}: { store?: MemoryLibraryStore; held?: readonly string[] } = {}) {
  const gates = new Map(held.map((name) => [name, Promise.withResolvers<undefined>()]));
  const creations: {
    slideshow: StoredSlideshow;
    intake: PictureIntake;
    after: AfterCreation;
  }[] = [];
  const opened: Route[] = [];
  const logged: unknown[] = [];
  const errors: unknown[] = [];
  const cleanUps: string[] = [];
  const songsChosen: string[] = [];
  const navigator = {
    route: START_ROUTE as Route, // cast: a test moves it on
    open: (route: Route) => void opened.push(route),
  };
  const toaster = new Toaster(new FakeScheduler());
  let imports = 0;
  let ids = 0;
  const flow = new NewSlideshowFlow({
    newIntake: () => {
      imports += 1;
      return sessionWith(store, {
        decode: async (file) => {
          await gates.get(file.name)?.promise;
          const blob = new Blob([file.name]);
          return { width: 300, height: 200, display: blob, thumbnail: blob };
        },
      }).session.intake;
    },
    store,
    newId: () => `show-${(ids += 1)}`,
    now: () => CREATED_AT,
    language: () => "en",
    automaticTitle: ({ title }) => Promise.resolve(`${title}, the second`),
    navigator,
    chooseSong: (slideshowId) => void songsChosen.push(slideshowId),
    created: (slideshow, intake, after) => {
      creations.push({ slideshow, intake, after });
      return Promise.resolve();
    },
    toaster,
    madeText: () => "made",
    openLabel: () => "open",
    deleteAbandonedMedia: () => void cleanUps.push("clean up"),
    reportError: (error) => void errors.push(error),
    log: (error) => void logged.push(error),
  });
  const states: NewSlideshowState[] = [];
  flow.subscribe((state) => states.push(state));
  return {
    flow,
    store,
    states,
    creations,
    navigator,
    opened,
    toaster,
    logged,
    errors,
    cleanUps,
    songsChosen,
    imports: () => imports,
    release: (name: string) => gates.get(name)?.resolve(undefined),
  };
}

/** What `begin` did: the chooser opened, the question asked, or nothing. */
function begun(flow: NewSlideshowFlow, sources: { folder: boolean; immich: boolean }): string[] {
  const calls: string[] = [];
  flow.begin(sources, {
    chooseFiles: () => calls.push("choose files"),
    ask: () => calls.push("ask"),
  });
  return calls;
}

describe("NewSlideshowFlow", () => {
  it("opens the file chooser at once when files are the only source", () => {
    expect(begun(setUp().flow, FILES_ONLY)).toEqual(["choose files"]);
  });

  it("asks where the pictures are when there is more than one source", () => {
    expect(begun(setUp().flow, { folder: true, immich: false })).toEqual(["ask"]);
    expect(begun(setUp().flow, { folder: false, immich: true })).toEqual(["ask"]);
  });

  it("creates the slideshow after the first stored picture and opens its screen", async () => {
    const { flow, store, states, creations, toaster } = setUp({ held: ["second.jpg"] });

    const taken = flow.take([FIRST, SECOND]);
    expect(flow.state).toEqual({ bringingIn: true, problem: null });
    await taken;

    const [creation] = creations;
    expect(creations).toHaveLength(1);
    expect(creation?.after.show).toBe(true);
    expect(creation?.intake.pictures.state.busy).toBe(true);
    const stored = await store.getSlideshow("show-1");
    expect(stored).toEqual(creation?.slideshow);
    expect(fileNames(stored)).toEqual(["first.jpg"]);
    expect(stored).toMatchObject({
      title: "July 2025, the second",
      createdAt: CREATED_AT.toISOString(),
      mood: "calm",
      songs: [],
    });
    expect(states.at(-1)).toEqual({ bringingIn: false, problem: null });
    expect(toaster.current).toBeNull();
  });

  it("asks for a song once the slideshow is stored, while its pictures still come in", async () => {
    const { flow, creations, songsChosen } = setUp({ held: ["second.jpg"] });

    await flow.take([FIRST, SECOND]);

    expect(creations[0]?.intake.pictures.state.busy).toBe(true);
    expect(songsChosen).toEqual(["show-1"]);
  });

  it("makes no slideshow when nothing could be read, and says so", async () => {
    const { flow, store, creations, cleanUps } = setUp();

    await flow.take([textFile("notes.txt"), textFile("list.txt")]);

    expect(flow.state).toEqual({
      bringingIn: false,
      problem: {
        kind: "nothingReadable",
        count: 2,
        refused: [],
        maxVideoBytes: expect.any(Number),
      },
    });
    expect(await store.listSlideshows()).toEqual([]);
    expect(creations).toEqual([]);
    expect(cleanUps).toEqual(["clean up"]);
  });

  it("names a refused video with its reason instead of calling it an unreadable picture", async () => {
    const { flow, creations } = setUp();

    await flow.take([textFile("notes.txt"), new File(["clip"], "clip.mp4", { type: "video/mp4" })]);

    expect(flow.state.problem).toMatchObject({
      kind: "nothingReadable",
      count: 1,
      refused: [{ fileName: "clip.mp4", reason: "videoUnplayable" }],
    });
    expect(creations).toEqual([]);
  });

  it("does nothing when the chooser is cancelled", async () => {
    const { flow, states, imports } = setUp();
    await flow.take([textFile("notes.txt")]);
    const before = flow.state;
    const published = states.length;

    await flow.take([]);

    expect(flow.state).toBe(before);
    expect(states).toHaveLength(published);
    expect(imports()).toBe(1);
  });

  it("ignores a second tap and a second choice while the first pictures come in", async () => {
    const { flow, creations, imports, release } = setUp({ held: ["first.jpg"] });
    const taken = flow.take([FIRST]);

    expect(begun(flow, FILES_ONLY)).toEqual([]);
    await flow.take([SECOND]);
    expect(imports()).toBe(1);

    release("first.jpg");
    await taken;
    expect(creations.map(({ slideshow }) => fileNames(slideshow))).toEqual([["first.jpg"]]);
  });

  it("leaves the user where they went meanwhile and offers the slideshow in a toast", async () => {
    const { flow, navigator, creations, opened, toaster, release } = setUp({ held: ["first.jpg"] });
    const taken = flow.take([FIRST]);
    navigator.route = { screen: "settings" };
    release("first.jpg");
    await taken;

    const [creation] = creations;
    expect(creation?.after.show).toBe(false);
    expect(toaster.current).toMatchObject({ text: "made", action: { label: "open" } });
    // The end of the import says nothing over the toast that still offers the slideshow.
    expect(creation?.after.endSaidAlready()).toBe(true);

    toaster.act();
    expect(opened).toEqual([{ screen: "slideshow", slideshowId: "show-1" }]);
    expect(creation?.after.endSaidAlready()).toBe(false);
  });

  it("says the storage is full when not even the first picture fits", async () => {
    const { flow, creations } = setUp({ store: new FullStore() });

    await flow.take([FIRST]);

    expect(flow.state.problem).toEqual({ kind: "storageFull" });
    expect(creations).toEqual([]);
  });

  it("keeps nothing and logs the cause when the slideshow cannot be stored", async () => {
    const store = new BrokenStore();
    const { flow, creations, logged, cleanUps } = setUp({ store });

    await flow.take([FIRST]);

    expect(flow.state).toEqual({ bringingIn: false, problem: { kind: "unexpected" } });
    expect(logged).toEqual([store.failure]);
    expect(creations).toEqual([]);
    expect(cleanUps).toEqual(["clean up"]);
  });

  it("drops the notice when it is dismissed and when pictures are chosen again", async () => {
    const { flow } = setUp({ held: ["first.jpg"] });
    await flow.take([textFile("notes.txt")]);
    expect(flow.state.problem).not.toBeNull();
    flow.dismissProblem();
    expect(flow.state.problem).toBeNull();

    await flow.take([textFile("notes.txt")]);
    void flow.take([FIRST]);
    expect(flow.state).toEqual({ bringingIn: true, problem: null });
  });
});
