import { describe, expect, it } from "vitest";
import { MemoryLibraryStore } from "../../library/testing/memory-store";
import type { Route } from "../navigation/route";
import { ImportFlow, type ImportFlowState } from "./import-flow";
import { intakeWith } from "./testing/intake-fixtures";
import { storedPicture } from "../testing/picture-fixtures";
import type { StoredSlideshow } from "../../library/stored-slideshow";

const NOW = new Date("2026-10-08T12:00:00Z");
const CREATED: StoredSlideshow = {
  id: "show-1",
  title: "Juli 2025",
  createdAt: "2026-10-08T12:00:00Z",
  pictures: [storedPicture("a")],
  songs: [],
  secondsPerPicture: 5,
};

function setUp(persistRefused: Promise<boolean> = Promise.resolve(false)) {
  const log: string[] = [];
  const opened: Route[] = [];
  const errors: unknown[] = [];
  const store = new MemoryLibraryStore();
  const flow = new ImportFlow({
    deleteAbandonedMedia: () => log.push("delete abandoned media"),
    navigator: { open: (route) => opened.push(route) },
    persistencePrompt: { afterCreate: () => persistRefused },
    focusPass: { start: () => log.push("look for focus") },
    analysisPass: { start: () => log.push("analyse music") },
    reportError: (error) => errors.push(error),
    automaticTitle: ({ title }) => Promise.resolve(title),
    toaster: { show: () => log.push("toast") },
    readyText: String,
    store,
    newId: () => "claim-1",
    now: () => NOW,
  });
  const states: ImportFlowState[] = [];
  flow.subscribe((state) => states.push(state));
  const createFromLibrary = () =>
    flow.createdFromLibrary(CREATED, intakeWith(store).intake, {
      show: true,
      endSaidAlready: () => false,
    });
  return { flow, log, opened, errors, states, createFromLibrary };
}

describe("ImportFlow", () => {
  it("offers the Play pulse once, only for the slideshow just created", async () => {
    const { flow, createFromLibrary } = setUp();

    await createFromLibrary();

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
    const { flow, states, createFromLibrary } = setUp(Promise.resolve(true));

    await createFromLibrary();

    expect(flow.persistRefused).toBe(true);
    expect(states.at(-1)?.persistRefused).toBe(true);
  });

  it("flags no refusal when storage is persistent", async () => {
    const { flow, createFromLibrary } = setUp(Promise.resolve(false));

    await createFromLibrary();

    expect(flow.persistRefused).toBe(false);
  });

  it("reports a failed persistence request", async () => {
    const failure = new Error("storage manager unavailable");
    const { flow, errors, opened, createFromLibrary } = setUp(Promise.reject(failure));

    await createFromLibrary();

    expect(opened.at(-1)).toEqual({ screen: "slideshow", slideshowId: "show-1" });
    expect(errors).toEqual([failure]);
    expect(flow.persistRefused).toBe(false);
  });
});
