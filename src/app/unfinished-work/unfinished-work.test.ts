import { describe, expect, it } from "vitest";
import { followUnfinishedWork } from "./unfinished-work";

/** A flow as the app knows it: its state, told at once and with every change. */
class FakeFlow<State> {
  readonly #listeners = new Set<(state: State) => void>();
  state: State;

  constructor(state: State) {
    this.state = state;
  }

  get listeners(): number {
    return this.#listeners.size;
  }

  subscribe(listener: (state: State) => void): () => void {
    this.#listeners.add(listener);
    listener(this.state);
    return () => this.#listeners.delete(listener);
  }

  set(state: State): void {
    this.state = state;
    for (const listener of this.#listeners) listener(state);
  }
}

/** A flow that tells only that something changed, and is read by `busy`. */
class FakeJob extends FakeFlow<boolean> {
  get busy(): boolean {
    return this.state;
  }
}

const NO_PICTURES = { busy: false, pictures: [] };
const READING = { busy: true, pictures: [] };
const CHOSEN = { busy: false, pictures: ["p1"] };

function selection(state: { busy: boolean; pictures: readonly string[] }) {
  return { intake: { pictures: new FakeFlow(state) } };
}

function setUp() {
  const flows = {
    importFlow: { running: new FakeJob(false) },
    newSlideshowFlow: new FakeFlow({ bringingIn: false }),
    immichSlideshows: new FakeFlow({ creating: false }),
    demoSlideshowFlow: new FakeFlow<{ kind: "idle" | "loading" }>({ kind: "idle" }),
    openFlow: new FakeFlow<{ opening: object | null }>({ opening: null }),
    exportJob: { work: new FakeJob(false) },
    serverCopies: { work: new FakeJob(false) },
    addFlow: new FakeFlow<{ session: ReturnType<typeof selection> | null }>({ session: null }),
  };
  const seen: boolean[] = [];
  const stop = followUnfinishedWork(flows, (unfinished) => seen.push(unfinished));
  return { flows, seen, stop };
}

type Flows = ReturnType<typeof setUp>["flows"];

const jobs: readonly {
  readonly job: string;
  readonly run: (flows: Flows, running: boolean) => void;
}[] = [
  { job: "a running import", run: ({ importFlow }, on) => importFlow.running.set(on) },
  {
    job: "a new slideshow's first picture",
    run: ({ newSlideshowFlow }, on) => newSlideshowFlow.set({ bringingIn: on }),
  },
  {
    job: "a server slideshow being made from Immich",
    run: ({ immichSlideshows }, on) => immichSlideshows.set({ creating: on }),
  },
  {
    job: "the demo slideshow's download",
    run: ({ demoSlideshowFlow }, on) => demoSlideshowFlow.set({ kind: on ? "loading" : "idle" }),
  },
  {
    job: "a .glissando file being opened",
    run: ({ openFlow }, on) => openFlow.set({ opening: on ? {} : null }),
  },
  { job: "a running export", run: ({ exportJob }, on) => exportJob.work.set(on) },
  {
    job: "a copy to or from the Glissando server",
    run: ({ serverCopies }, on) => serverCopies.work.set(on),
  },
];

describe("followUnfinishedWork", () => {
  it("says at once that nothing is unfinished", () => {
    expect(setUp().seen).toEqual([false]);
  });

  it.each(jobs)("counts $job until it ends", ({ run }) => {
    const { flows, seen } = setUp();

    run(flows, true);
    run(flows, false);

    expect(seen).toEqual([false, true, false]);
  });

  it("stays unfinished until the last of two jobs ends", () => {
    const { flows, seen } = setUp();

    flows.exportJob.work.set(true);
    flows.importFlow.running.set(true);
    flows.exportJob.work.set(false);
    expect(seen).toEqual([false, true]);

    flows.importFlow.running.set(false);
    expect(seen).toEqual([false, true, false]);
  });

  it("counts a kept selection from its first file until the adding ends", () => {
    const { flows, seen } = setUp();
    const session = selection(NO_PICTURES);

    flows.addFlow.set({ session });
    expect(seen).toEqual([false]);

    session.intake.pictures.set(READING);
    session.intake.pictures.set(CHOSEN);
    expect(seen).toEqual([false, true]);

    flows.addFlow.set({ session: null });
    expect(seen).toEqual([false, true, false]);
    expect(session.intake.pictures.listeners).toBe(0);
  });

  it("does not count a kept adding whose selection was removed", () => {
    const { flows, seen } = setUp();
    const session = selection(CHOSEN);
    flows.addFlow.set({ session });

    session.intake.pictures.set(NO_PICTURES);

    expect(seen).toEqual([false, true, false]);
  });

  it("hears nothing more once stopped", () => {
    const { flows, seen, stop } = setUp();
    const session = selection(NO_PICTURES);
    flows.addFlow.set({ session });

    stop();
    flows.exportJob.work.set(true);
    session.intake.pictures.set(CHOSEN);

    expect(seen).toEqual([false]);
    expect(session.intake.pictures.listeners).toBe(0);
  });
});
