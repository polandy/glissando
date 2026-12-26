import { createRawSnippet, type ComponentProps } from "svelte";
import { FocusPass } from "../../../library/focus-pass";
import { FakeFocusDetector } from "../../../library/testing/fake-focus-detector";
import type { MemoryLibraryStore } from "../../../library/testing/memory-store";
import { FakeScheduler } from "../../../ui-kit/testing/fake-scheduler";
import { createTranslator, type Language } from "../../i18n/translator";
import type { RunningImports } from "../../import/running-imports";
import { createStorageChosenSongMarks } from "../../sample-music/chosen-song-marks";
import { createMemoryStorage } from "../../testing/memory-storage";
import { mountWithTranslator } from "../../testing/mount-with-translator";
import { Toaster } from "../../toast/toaster";
import StartRoute from "../StartRoute.svelte";

const NOTHING_RUNS: Pick<RunningImports, "busy" | "subscribe" | "forget"> = {
  busy: false,
  subscribe: () => () => {},
  forget: () => Promise.resolve(),
};

/** The start route on `store`, without a server; any error it reports fails the test. */
export function mountStart(
  store: MemoryLibraryStore,
  {
    language = "de",
    runningImports = NOTHING_RUNS,
    overrides = {},
  }: {
    language?: Language;
    runningImports?: typeof NOTHING_RUNS;
    /** Props that replace the harness's own. */
    overrides?: Partial<ComponentProps<typeof StartRoute>>;
  } = {},
) {
  const pass = new FocusPass({
    store,
    detector: new FakeFocusDetector(() => ({ kind: "none" })),
    log: () => {},
    reportError: () => {},
  });
  const props = {
    store,
    serverLibrary: {
      availability: { subscribe: () => () => {} },
      store: {},
      memory: {},
    } as never,
    serverMade: () => () => {},
    focusPass: pass,
    serverFocusPass: pass,
    playStartAnimation: false,
    onError: (error: unknown) => {
      throw error;
    },
    now: () => new Date("2025-12-01T10:00:00Z"),
    onCreate: () => {},
    onOpen: () => {},
    updateWaiting: false,
    onSettings: () => {},
    onOpenFile: () => {},
    notice: null,
    onDismissNotice: () => {},
    onReload: () => {},
    statusBar: createRawSnippet(() => ({ render: () => "<footer></footer>" })),
    serverOn: false,
    onSetUpFrame: () => {},
    onHideFrameCard: () => {},
    frameCardShown: false,
    demoSlideshow: {
      state: { kind: "idle" as const, online: true },
      subscribe: () => () => {},
      start: async () => {},
    },
    publicInstall: false,
    toaster: new Toaster(new FakeScheduler()),
    newId: () => "new-id",
    chosenSongMarks: createStorageChosenSongMarks(createMemoryStorage(), () => {}),
    setAside: { forget: () => Promise.resolve() },
    runningImports,
    cutOffImports: { forget: () => {} },
    deviceLinks: { forget: () => Promise.resolve() },
    onSaveAsFile: () => {},
    onDropPictures: () => {},
    ...overrides,
  };
  return mountWithTranslator(StartRoute, props, { current: createTranslator(language) });
}
