import { createMemoryStorage } from "../testing/memory-storage";
import { createStorageChosenSongMarks } from "../sample-music/chosen-song-marks";
import "../../styles/tokens.css";
import "../../styles/base.css";
import { createRawSnippet } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { FocusPass } from "../../library/focus-pass";
import { FakeFocusDetector } from "../../library/testing/fake-focus-detector";
import { MemoryLibraryStore } from "../../library/testing/memory-store";
import { FakeScheduler } from "../../ui-kit/testing/fake-scheduler";
import { createTranslator, type Language } from "../i18n/translator";
import { Toaster } from "../toast/toaster";
import { whenRendered } from "../testing/when-rendered";
import { mountWithTranslator } from "../testing/mount-with-translator";
import { storedPicture } from "../testing/picture-fixtures";
import StartRoute from "./StartRoute.svelte";
import { storeWithShow } from "./slideshow-route-harness";

/** Engines set the card text a few pixels apart. */
const CARD_HEIGHT_TOLERANCE = 16;
/** Layout sizes come in whole pixels. */
const ROUNDING = 1;
/** The space between the heading and the cards. */
const GAP = 24;
let destroy = () => {};
afterEach(() => destroy());

/** A store with one slideshow of a few minutes with music, made on `createdAt`. */
async function storeWithTypicalShow(createdAt: string): Promise<MemoryLibraryStore> {
  const store = new MemoryLibraryStore();
  const pictures = Array.from({ length: 40 }, (_, index) => storedPicture(`p${index}`));
  for (const picture of pictures) {
    await store.putPicture(picture.id, { display: new Blob([]), thumbnail: new Blob([]) });
  }
  await store.saveSlideshow({
    id: "typical",
    title: "Juli 2025",
    createdAt,
    pictures,
    secondsPerPicture: 5,
    songs: [{ id: "m1", fileName: "song.mp3", durationMs: 60_000, mimeType: "audio/mpeg" }],
  });
  return store;
}

/** A store whose slideshow list stays pending until `release` is called. */
async function delayedStore(filled: () => Promise<MemoryLibraryStore> = storeWithShow) {
  const store = await filled();
  let release = () => {};
  const loaded = new Promise<void>((resolve) => (release = resolve));
  const list = store.listSlideshows.bind(store);
  store.listSlideshows = async () => {
    await loaded;
    return list();
  };
  return { store, release };
}

function mountStart(store: MemoryLibraryStore, language: Language = "de") {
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
    onSaveAsFile: () => {},
  };
  const mounted = mountWithTranslator(StartRoute, props, { current: createTranslator(language) });
  destroy = mounted.destroy;
  return mounted.target;
}

/** The element, or a failing test instead of a null dereference. */
function present<T extends Element>(element: T | null | undefined, what: string): T {
  if (element == null) {
    throw new Error(`${what} is missing`);
  }
  return element;
}

describe("the start route while the slideshows load", () => {
  it("shows three skeleton cards with a busy label, then the cards in the same place", async () => {
    const { store, release } = await delayedStore();
    const target = mountStart(store);

    expect(target.querySelector('[aria-busy="true"]')?.getAttribute("aria-label")).toBe("Lädt …");
    const skeleton = present(target.querySelector<HTMLElement>("ul.skeleton"), "skeleton");
    expect(skeleton.children).toHaveLength(3);
    const before = skeleton.getBoundingClientRect();
    const blockHeight = present(skeleton.firstElementChild, "skeleton card").getBoundingClientRect()
      .height;

    release();
    const grid = (await whenRendered(target, "ul.grid")) as HTMLElement;

    expect(target.querySelector("ul.skeleton")).toBeNull();
    expect(target.querySelector('[aria-busy="true"]')).toBeNull();
    // Only the header and the section heading arrive above the cards.
    const head = present(
      target.querySelector<HTMLElement>(".head"),
      "heading",
    ).getBoundingClientRect();
    expect(grid.getBoundingClientRect().top - before.top).toBeLessThanOrEqual(
      head.bottom - before.top + GAP,
    );
    const cardHeight = present(grid.firstElementChild, "first card").getBoundingClientRect().height;
    expect(Math.abs(cardHeight - blockHeight)).toBeLessThanOrEqual(CARD_HEIGHT_TOLERANCE);
  });

  it("stands two skeleton cards in a row on a phone", async () => {
    await page.viewport(412, 915);
    const { store } = await delayedStore();
    const target = mountStart(store);

    const skeleton = present(target.querySelector<HTMLElement>("ul.skeleton"), "skeleton");
    const [first, second] = [...skeleton.children].map((card) => card.getBoundingClientRect());

    expect(second?.top).toBe(first?.top);
    expect(second?.left).toBeGreaterThan(first?.right ?? Number.POSITIVE_INFINITY);
  });

  // A date of this year and one that carries its year: on a small phone only the second wraps.
  const CASES = [320, 360, 1194].flatMap((width) =>
    (["de", "en"] as const).flatMap((language) =>
      ["2025-07-02T00:00:00Z", "2024-09-30T12:00:00Z"]
        // Beyond the small phones a date with its year may wrap or not, so only the short one.
        .filter((createdAt) => width <= 360 || createdAt.startsWith("2025"))
        .map((createdAt) => ({ width, language, createdAt })),
    ),
  );

  it("keeps the skeleton inside a 390 px phone", async () => {
    await page.viewport(390, 844);
    const { store } = await delayedStore();
    mountStart(store);

    const root = document.documentElement;
    expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
  });

  it.each(CASES)(
    "stands a skeleton card as big as the loaded one at $width px, in $language, made $createdAt",
    async ({ width, language, createdAt }) => {
      await page.viewport(width, 800);
      const { store, release } = await delayedStore(() => storeWithTypicalShow(createdAt));
      const target = mountStart(store, language);
      // Layout sizes, which the screen's entrance animation does not scale.
      const skeleton = present(target.querySelector<HTMLElement>("ul.skeleton > li"), "skeleton");
      const [skeletonWidth, skeletonHeight] = [skeleton.offsetWidth, skeleton.offsetHeight];
      const root = document.documentElement;
      expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);

      release();
      const grid = (await whenRendered(target, "ul.grid")) as HTMLElement;

      const card = present(grid.querySelector<HTMLElement>("li"), "first card");
      expect(Math.abs(card.offsetWidth - skeletonWidth)).toBeLessThanOrEqual(ROUNDING);
      expect(Math.abs(card.offsetHeight - skeletonHeight)).toBeLessThanOrEqual(ROUNDING);
    },
  );
});
