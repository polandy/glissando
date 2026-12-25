import { describe, expect, it } from "vitest";
import { MemoryLibraryStore } from "../../library/testing/memory-store";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import type { Route } from "../navigation/route";
import { storedPicture } from "../testing/picture-fixtures";
import { ImportFlow, type ImportFlowState } from "./import-flow";
import type { SetAsideGroup } from "./picture-culling";
import type { SkippedFile } from "../../import/picture-import";

const NOW = new Date("2026-10-08T12:00:00Z");
const CREATED: StoredSlideshow = {
  id: "show-1",
  title: "Juli 2025",
  createdAt: "2026-10-08T12:00:00Z",
  pictures: [storedPicture("a")],
  songs: [],
  secondsPerPicture: 5,
};
const SET_ASIDE: readonly SetAsideGroup[] = [
  { kind: "similar", keptId: "a", pictures: [storedPicture("s1")] },
  { kind: "blurry", pictures: [storedPicture("s2")] },
];

/** A session whose discard settles only when the test says so. */
class FakeSession {
  readonly id: number;
  setAside: readonly SetAsideGroup[] = [];
  skipped: readonly SkippedFile[] = [];
  readonly running = null;
  readonly preferHome = () => {};
  #settle: { resolve: () => void; reject: (error: unknown) => void } | null = null;

  constructor(id: number) {
    this.id = id;
  }

  discard(): Promise<void> {
    return new Promise((resolve, reject) => (this.#settle = { resolve, reject }));
  }

  discarded(): void {
    this.#settle?.resolve();
  }

  failDiscard(error: unknown): void {
    this.#settle?.reject(error);
  }
}

function setUp(
  persistRefused: Promise<boolean> = Promise.resolve(false),
  store = new MemoryLibraryStore(),
  log: string[] = [],
) {
  let ids = 0;
  const opened: Route[] = [];
  const errors: unknown[] = [];
  const sessions: FakeSession[] = [];
  const flow = new ImportFlow<FakeSession>({
    newImportSession: () => {
      const session = new FakeSession(sessions.length + 1);
      sessions.push(session);
      return session;
    },
    deleteAbandonedMedia: () => log.push("delete abandoned media"),
    navigator: {
      open: (route) => opened.push(route),
      back: () => log.push("back"),
    },
    persistencePrompt: { afterCreate: () => persistRefused },
    focusPass: { start: () => log.push("look for focus") },
    analysisPass: { start: () => log.push("analyse music") },
    reportError: (error) => errors.push(error),
    automaticTitle: ({ title }) => Promise.resolve(title),
    toaster: { show: () => log.push("toast") },
    readyText: String,
    store,
    newId: () => `claim-${++ids}`,
    now: () => NOW,
  });
  const states: ImportFlowState<FakeSession>[] = [];
  flow.subscribe((state) => states.push(state));
  return { flow, log, opened, errors, sessions, states, store };
}

/** A flow that created "show-1" from an import with s1 and s2, both stored, set aside. */
async function createdWithSetAside(store = new MemoryLibraryStore(), log: string[] = []) {
  for (const id of ["s1", "s2"]) {
    await store.putPicture(id, { display: new Blob([id]), thumbnail: new Blob([id]) });
  }
  const context = setUp(undefined, store, log);
  context.flow.open();
  const session = context.sessions[0];
  if (session === undefined) throw new Error("no import session started");
  session.setAside = SET_ASIDE;
  await context.flow.created(CREATED);
  return context;
}

/** Whether the store still has picture `id` once a clean-up ran. */
async function survivesCleanUp(store: MemoryLibraryStore, id: string): Promise<boolean> {
  await store.deleteUnreferencedMedia(NOW);
  return store.thumbnailBlob(id).then(
    () => true,
    () => false,
  );
}

describe("ImportFlow", () => {
  it("starts one import session for the import screen and keeps it across visits", () => {
    const { flow, sessions, opened } = setUp();

    flow.open();
    flow.ensureSession();

    expect(sessions).toHaveLength(1);
    expect(flow.session).toBe(sessions[0]);
    expect(opened).toEqual([{ screen: "import", step: "pictures" }]);
  });

  it("deletes abandoned media only once the store spares the discarded import", async () => {
    const { flow, log, sessions } = setUp();
    flow.open();

    const discarding = flow.discard(false);
    expect(log).toEqual([]);
    sessions[0]?.discarded();
    await discarding;

    expect(log).toEqual(["delete abandoned media"]);
    expect(flow.session).toBe(sessions[0]);
  });

  it("forgets the session and goes back when the discard leaves the import", async () => {
    const { flow, log, sessions, states } = setUp();
    flow.open();

    const discarding = flow.discard(true);
    sessions[0]?.discarded();
    await discarding;

    expect(log).toEqual(["back", "delete abandoned media"]);
    expect(flow.session).toBeNull();
    expect(states.at(-1)?.session).toBeNull();
  });

  it("reports a failed discard and leaves the media alone", async () => {
    const { flow, log, errors, sessions } = setUp();
    flow.open();
    const failure = new Error("the store is closed");

    const discarding = flow.discard(false);
    sessions[0]?.failDiscard(failure);
    await discarding;

    expect(errors).toEqual([failure]);
    expect(log).toEqual([]);
  });

  it("after creating: forgets the session, cleans up and opens the slideshow", async () => {
    const { flow, log, opened, sessions } = setUp();
    flow.open();

    await flow.created(CREATED);

    expect(sessions).toHaveLength(1);
    expect(flow.session).toBeNull();
    expect(log).toEqual(["delete abandoned media", "look for focus", "analyse music"]);
    expect(opened.at(-1)).toEqual({ screen: "slideshow", slideshowId: "show-1" });
  });

  it("offers the Play pulse once, only for the slideshow just created", async () => {
    const { flow } = setUp();
    flow.open();

    await flow.created(CREATED);

    expect(flow.takePlayPulse("other")).toBe(false);
    expect(flow.takePlayPulse("show-1")).toBe(true);
    expect(flow.takePlayPulse("show-1")).toBe(false);
  });

  it("looks for the focus and listens for the beats of a slideshow created from a file", async () => {
    const { flow, log } = setUp();

    await flow.afterCreate();

    expect(log).toEqual(["look for focus", "analyse music"]);
  });

  it("flags a refusal of persistent storage after creating", async () => {
    const { flow, states } = setUp(Promise.resolve(true));

    await flow.created(CREATED);
    expect(flow.persistRefused).toBe(true);
    expect(states.at(-1)?.persistRefused).toBe(true);
  });

  it("flags no refusal when storage is persistent", async () => {
    const { flow } = setUp(Promise.resolve(false));

    await flow.created(CREATED);

    expect(flow.persistRefused).toBe(false);
  });

  it("reports a failed persistence request", async () => {
    const failure = new Error("storage manager unavailable");
    const { flow, errors, opened } = setUp(Promise.reject(failure));

    await flow.created(CREATED);

    expect(opened.at(-1)).toEqual({ screen: "slideshow", slideshowId: "show-1" });
    expect(errors).toEqual([failure]);
    expect(flow.persistRefused).toBe(false);
  });

  it("hands the skipped files to the slideshow it created", async () => {
    const { flow, sessions } = setUp();
    flow.open();
    const session = sessions[0];
    if (session === undefined) throw new Error("no import session started");
    session.skipped = [
      { fileName: "notizen.txt", reason: "unsupported" },
      { fileName: "kaputt.jpg", reason: "undecodable" },
      { fileName: "riesig.jpg", reason: "tooLarge" },
      { fileName: "fern.jpg", reason: "notDownloaded" },
      { fileName: "leer.jpg", reason: "unreadable" },
      { fileName: "doppelt.jpg", reason: "chosenTwice" },
      { fileName: "drin.jpg", reason: "alreadyIn" },
      { fileName: "kurz.mp4", reason: "videoTooShort" },
    ];

    await flow.created(CREATED);

    expect(flow.skippedFiles.groupsOf("show-1")).toEqual([
      { lead: "import.skipped", fileNames: ["notizen.txt", "leer.jpg"] },
      { lead: "import.undecodable", fileNames: ["kaputt.jpg"] },
      { lead: "import.tooLarge", fileNames: ["riesig.jpg"] },
      { lead: "import.notDownloaded", fileNames: ["fern.jpg"] },
    ]);
    expect(flow.skippedFiles.groupsOf("other")).toEqual([]);
  });

  it("hands the pictures set aside to the slideshow it created and keeps them claimed", async () => {
    const { flow, store } = await createdWithSetAside();

    expect(flow.setAside.groupsOf("show-1")).toEqual(SET_ASIDE);
    expect(flow.setAside.groupsOf("other")).toEqual([]);
    expect(await survivesCleanUp(store, "s1")).toBe(true);
    expect(await survivesCleanUp(store, "s2")).toBe(true);
  });

  it("claims the pictures set aside before the clean-up runs", async () => {
    const store = new MemoryLibraryStore();
    const log: string[] = [];
    const claimMedia = store.claimMedia.bind(store);
    store.claimMedia = async (claimId, startedAt, mediaId) => {
      await claimMedia(claimId, startedAt, mediaId);
      log.push(`claimed ${mediaId}`);
    };
    await createdWithSetAside(store, log);

    expect(log.slice(0, 3)).toEqual(["claimed s1", "claimed s2", "delete abandoned media"]);
  });

  it("releases them when the list is forgotten", async () => {
    const { flow, store } = await createdWithSetAside();
    expect(await survivesCleanUp(store, "s1")).toBe(true);

    await flow.setAside.forget("show-1");

    expect(flow.setAside.groupsOf("show-1")).toEqual([]);
    expect(await survivesCleanUp(store, "s1")).toBe(false);
  });

  it("offers nothing and reports the failure when the pictures cannot be claimed", async () => {
    const store = new MemoryLibraryStore();
    const failure = new Error("the store is closed");
    store.claimMedia = () => Promise.reject(failure);
    const { flow, errors, log } = await createdWithSetAside(store);

    expect(errors).toEqual([failure]);
    expect(flow.setAside.groupsOf("show-1")).toEqual([]);
    expect(log).toContain("delete abandoned media");
  });

  it("puts a picture taken in back where it was", async () => {
    const { flow } = await createdWithSetAside();

    flow.setAside.takeOut("show-1", ["s1"]);
    expect(flow.setAside.groupsOf("show-1")).toEqual([SET_ASIDE[1]]);
    flow.setAside.putBack("show-1", ["s1"]);

    expect(flow.setAside.groupsOf("show-1")).toEqual(SET_ASIDE);
  });
});
