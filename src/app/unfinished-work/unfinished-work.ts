import { hasSelection } from "../import/import-view";
import type { DemoSlideshowState } from "../start/demo-slideshow-flow";

interface Source<State> {
  /** Tells the listener at once and with every change; returns the unsubscribe function. */
  subscribe(listener: (state: State) => void): () => void;
}

interface Job {
  readonly busy: boolean;
  /** As a source's, without the state. */
  subscribe(listener: () => void): () => void;
}

type DemoState = DemoSlideshowState["kind"];
type Selection = Parameters<typeof hasSelection>[0];

interface Adding {
  readonly intake: { readonly pictures: Source<Selection> };
}

/** The app's flows whose work ends with the page, as `createAppFlows` returns them. */
export interface UnfinishedWorkFlows {
  readonly importFlow: { readonly running: Job };
  readonly newSlideshowFlow: Source<{ readonly bringingIn: boolean }>;
  readonly immichSlideshows: Source<{ readonly creating: boolean }>;
  readonly demoSlideshowFlow: Source<{ readonly kind: DemoState }>;
  readonly openFlow: Source<{ readonly opening: object | null }>;
  readonly exportJob: { readonly work: Job };
  readonly serverCopies: { readonly work: Job };
  readonly addFlow: Source<{ readonly session: Adding | null }>;
}

/** Whether the demo slideshow's download runs, by its flow's state. */
const DEMO_LOADS: Readonly<Record<DemoState, boolean>> = { idle: false, loading: true };

/** Tells at once and with every change whether a reload would lose work (ADR-0005). */
export function followUnfinishedWork(
  flows: UnfinishedWorkFlows,
  listener: (unfinished: boolean) => void,
): () => void {
  const unfinished = new Set<object>();
  let told: boolean | null = null;
  /** False while subscribing, so the first call tells the whole answer, and once stopped. */
  let listening = false;

  function tell(): void {
    const now = unfinished.size > 0;
    if (!listening || now === told) return;
    told = now;
    listener(now);
  }
  function mark(source: object, isUnfinished: boolean): void {
    if (isUnfinished) unfinished.add(source);
    else unfinished.delete(source);
    tell();
  }
  const follow = <State>(source: Source<State>, isUnfinished: (state: State) => boolean) =>
    source.subscribe((state) => mark(source, isUnfinished(state)));
  const followJob = (job: Job) => job.subscribe(() => mark(job, job.busy));

  let selection: Source<Selection> | null = null;
  let stopSelection = () => {};
  function followSelection(next: Source<Selection> | null): void {
    if (next === selection) return;
    stopSelection();
    const previous = selection;
    selection = next;
    stopSelection = next === null ? () => {} : follow(next, hasSelection);
    if (previous !== null) mark(previous, false);
  }

  const stops = [
    followJob(flows.importFlow.running),
    follow(flows.newSlideshowFlow, ({ bringingIn }) => bringingIn),
    follow(flows.immichSlideshows, ({ creating }) => creating),
    follow(flows.demoSlideshowFlow, ({ kind }) => DEMO_LOADS[kind]),
    follow(flows.openFlow, ({ opening }) => opening !== null),
    followJob(flows.exportJob.work),
    followJob(flows.serverCopies.work),
    flows.addFlow.subscribe(({ session }) => followSelection(session?.intake.pictures ?? null)),
  ];
  listening = true;
  tell();
  return () => {
    listening = false;
    for (const stop of stops) stop();
    stopSelection();
  };
}
