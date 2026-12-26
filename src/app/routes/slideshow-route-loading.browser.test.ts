import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { FocusPass } from "../../library/focus-pass";
import { FakeFocusDetector } from "../../library/testing/fake-focus-detector";
import type { MemoryLibraryStore } from "../../library/testing/memory-store";
import { whenRendered } from "../testing/when-rendered";
import { mountRoute, storeWithShow, unmountRoute } from "./slideshow-route-harness";

/** Engines set the tile a few pixels apart. */
const TILE_HEIGHT_TOLERANCE = 24;

afterEach(() => unmountRoute());

/** A store whose slideshow stays pending until `release` is called. */
async function delayedStore() {
  const store = await storeWithShow();
  let release = () => {};
  const loaded = new Promise<void>((resolve) => (release = resolve));
  const get = store.getSlideshow.bind(store);
  store.getSlideshow = async (id) => {
    await loaded;
    return get(id);
  };
  return { store, release };
}

function idleFocusPass(store: MemoryLibraryStore) {
  return new FocusPass({
    store,
    detector: new FakeFocusDetector(() => ({ kind: "none" })),
    log: () => {},
    reportError: () => {},
  });
}

/** The element, or a failing test instead of a null dereference. */
function present<T extends Element>(element: T | null | undefined, what: string): T {
  if (element == null) {
    throw new Error(`${what} is missing`);
  }
  return element;
}

describe("the slideshow route while the slideshow loads", () => {
  it("shows the song of a new slideshow that arrives before the slideshow has loaded", async () => {
    const { store, release } = await delayedStore();
    const song = { id: "m1", fileName: "Sommerwind.mp3", durationMs: 1, mimeType: "audio/mpeg" };
    const { target } = mountRoute(
      store,
      idleFocusPass(store),
      null,
      undefined,
      undefined,
      undefined,
      {
        isComing: () => false,
        subscribe: () => () => {},
        follow: (_id, takeOver) => {
          takeOver((slideshow) => ({ ...slideshow, songs: [song] }));
          return () => {};
        },
      },
    );

    release();

    await whenRendered(target, "ol.strip");
    await expect.element(page.getByRole("button", { name: /Sommerwind\.mp3/ })).toBeVisible();
  });

  it("shows a skeleton strip with a busy label, then the strip in the same place", async () => {
    const { store, release } = await delayedStore();
    const { target } = mountRoute(store, idleFocusPass(store), null);

    expect(target.querySelector('[aria-busy="true"]')?.getAttribute("aria-label")).toBe("Lädt …");
    const skeleton = present(target.querySelector<HTMLElement>("ul.skeleton"), "skeleton");
    expect(skeleton.children.length).toBeGreaterThan(0);
    const before = skeleton.getBoundingClientRect();
    const blockHeight = present(
      skeleton.firstElementChild,
      "skeleton block",
    ).getBoundingClientRect().height;

    release();
    const strip = (await whenRendered(target, "ol.strip")) as HTMLElement;

    expect(target.querySelector("ul.skeleton")).toBeNull();
    expect(target.querySelector('[aria-busy="true"]')).toBeNull();
    const tile = present(strip.firstElementChild, "strip tile").getBoundingClientRect();
    expect(Math.abs(tile.height - blockHeight)).toBeLessThanOrEqual(TILE_HEIGHT_TOLERANCE);
    // Only the screen's header and the strip's heading arrive above the strip.
    expect(strip.getBoundingClientRect().top - before.top).toBeLessThanOrEqual(
      target.getBoundingClientRect().height,
    );
  });

  it("stands three skeleton tiles in a row on a small phone", async () => {
    await page.viewport(320, 800);
    const { store } = await delayedStore();
    const { target } = mountRoute(store, idleFocusPass(store), null);

    const skeleton = present(target.querySelector<HTMLElement>("ul.skeleton"), "skeleton");
    const tops = [...skeleton.children].map((tile) => tile.getBoundingClientRect().top);

    expect(tops.filter((top) => top === tops[0])).toHaveLength(3);
    const root = document.documentElement;
    expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
  });
});
