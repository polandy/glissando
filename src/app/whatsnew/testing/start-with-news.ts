import { createRawSnippet, flushSync, type ComponentProps } from "svelte";
import { expect } from "vitest";
import { createTranslator, type Language } from "../../i18n/translator";
import StartScreen from "../../screens/StartScreen.svelte";
import type { SlideshowSummary } from "../../screens/view-models";
import { finishTransitions } from "../../testing/finish-transitions";
import { createMemoryStorage } from "../../testing/memory-storage";
import { mountWithTranslator } from "../../testing/mount-with-translator";
import { createWhatsNew } from "../create-whats-new";
import { newsFile, type NewsSection } from "./news-file";

const SEEN_KEY = "glissando.whatsNewSeen";

const SUMMARY: SlideshowSummary = {
  id: "lake",
  title: "Summer at the lake",
  coverUrls: [],
  pictureCount: 12,
  durationSeconds: 60,
  hasMusic: false,
  createdAt: "2025-06-01T00:00:00Z",
};

/** The news of a start in `running` on a device that last saw `seen`. */
export function newsOnDevice(running: string, seen: string | null, news: readonly NewsSection[]) {
  const storage = createMemoryStorage(seen === null ? {} : { [SEEN_KEY]: seen });
  const build = { version: running, commit: "87dd486", commitDate: "2025-12-26T10:00:00.000Z" };
  const failOnError = (error: unknown) => {
    throw error;
  };
  const start = () => createWhatsNew(storage, build, failOnError, newsFile(news));
  return { whatsNew: start(), seen: () => storage.getItem(SEEN_KEY), startAgain: start };
}

/** The start screen with one slideshow, in English unless told otherwise. */
export function mountStartScreen(
  overrides: Partial<ComponentProps<typeof StartScreen>>,
  language: Language = "en",
) {
  return mountWithTranslator(
    StartScreen,
    {
      slideshows: [SUMMARY],
      focusSearches: new Map(),
      serverFocusSearches: new Map(),
      onCreate: () => {},
      today: "2025-12-27T10:00:00Z",
      onOpen: () => {},
      onSettings: () => {},
      onOpenFile: () => {},
      onDrop: () => {},
      onDropError: () => {},
      notice: null,
      onDismissNotice: () => {},
      onReload: () => {},
      onSetUpFrame: () => {},
      onHideFrameCard: () => {},
      updateWaiting: false,
      statusBar: createRawSnippet(() => ({ render: () => "<footer></footer>" })),
      ...overrides,
    },
    { current: createTranslator(language) },
  );
}

/** One version with more points than the notice shows, one without points, one pending. */
const NEWS: readonly NewsSection[] = [
  ["0.1.30", ["Pending"]],
  ["0.1.27", ["Alpha", "Beta", "Gamma", "Delta"]],
  ["0.1.26", ["Epsilon"]],
  ["0.1.25", null],
  ["0.1.24", ["Zeta"]],
  ["0.1.23", ["Eta"]],
];

export const text = (element: Element | null | undefined) =>
  (element?.textContent ?? "").replace(/\s+/g, " ").trim();

/** The start screen in `running` on a device that last saw `seen`. */
export function startWithNews(
  running: string,
  seen: string | null,
  overrides: Parameters<typeof mountStartScreen>[0] = {},
  language: "de" | "en" = "en",
) {
  const device = newsOnDevice(running, seen, NEWS);
  const mounted = mountStartScreen({ whatsNew: device.whatsNew, ...overrides }, language);
  const { target } = mounted;
  const notice = () => target.querySelector<HTMLElement>('section[aria-labelledby="whats-new"]');
  return {
    ...device,
    target,
    destroy: mounted.destroy,
    notice,
    heading: () => target.querySelector<HTMLElement>("h1"),
    titles: () => [...(notice()?.querySelectorAll("li b") ?? [])].map(text),
    versions: () => [...(notice()?.querySelectorAll("h3") ?? [])].map(text),
    /** Resolves once the notice has left, its glide jumped to the end. */
    gone: async () => {
      flushSync();
      finishTransitions();
      await expect.poll(notice).toBeNull();
    },
  };
}
