import { createMemoryStorage } from "../testing/memory-storage";
import { createStorageChosenSongMarks } from "../sample-music/chosen-song-marks";
import { createRawSnippet } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { FocusPass } from "../../library/focus-pass";
import { FakeFocusDetector } from "../../library/testing/fake-focus-detector";
import type { MemoryLibraryStore } from "../../library/testing/memory-store";
import { FakeScheduler } from "../../ui-kit/testing/fake-scheduler";
import { createTranslator } from "../i18n/translator";
import { mountWithTranslator } from "../testing/mount-with-translator";
import { whenRendered } from "../testing/when-rendered";
import { Toaster } from "../toast/toaster";
import StartRoute from "./StartRoute.svelte";
import { storeWithShow } from "./slideshow-route-harness";

let destroy = () => {};
afterEach(() => destroy());

function mountStart(store: MemoryLibraryStore) {
  const pass = new FocusPass({
    store,
    detector: new FakeFocusDetector(() => ({ kind: "none" })),
    log: () => {},
    reportError: () => {},
  });
  const toaster = new Toaster(new FakeScheduler());
  const saved: string[] = [];
  const mounted = mountWithTranslator(
    StartRoute,
    {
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
      onDropPictures: () => {},
      notice: null,
      onDismissNotice: () => {},
      onReload: () => {},
      statusBar: createRawSnippet(() => ({ render: () => "<footer></footer>" })),
      serverOn: false,
      onSetUpFrame: () => {},
      onHideFrameCard: () => {},
      frameCardShown: false,
      demoSlideshow: {
        state: { kind: "idle", online: true },
        subscribe: () => () => {},
        start: async () => {},
      },
      publicInstall: false,
      toaster,
      newId: () => "copy-id",
      chosenSongMarks: createStorageChosenSongMarks(createMemoryStorage(), () => {}),
      setAside: { forget: () => Promise.resolve() },
      cutOffImports: { forget: () => {} },
      deviceLinks: { forget: () => Promise.resolve() },
      runningImports: { busy: false, subscribe: () => () => {}, forget: async () => {} },
      onSaveAsFile: (id: string) => saved.push(id),
    },
    { current: createTranslator("en") },
  );
  destroy = mounted.destroy;
  return { target: mounted.target, toaster, saved };
}

const names = (target: HTMLElement) =>
  [...target.querySelectorAll(".card .name")].map((name) => name.textContent);

async function showsNames(target: HTMLElement, expected: readonly string[]): Promise<void> {
  await whenRendered(target, "ul.grid", () => {
    return JSON.stringify(names(target)) === JSON.stringify(expected);
  });
  expect(names(target)).toEqual(expected);
}

function click(target: HTMLElement, selector: string, text?: string): void {
  const found = [...target.ownerDocument.querySelectorAll<HTMLElement>(selector)].find(
    (element) => text === undefined || element.textContent?.trim() === text,
  );
  if (found === undefined) throw new Error(`${selector} ${text ?? ""} is missing`);
  found.click();
}

async function chooseFromMenu(target: HTMLElement, item: string): Promise<void> {
  click(target, ".card-menu .more");
  await whenRendered(target, '[role="menu"]');
  click(target, '[role="menuitem"]', item);
}

describe("the library card menu", () => {
  it("opens with the card's name on the ⋯ button and lists the four actions", async () => {
    const { target } = mountStart(await storeWithShow());
    await whenRendered(target, "ul.grid");

    click(target, ".card-menu .more");
    await whenRendered(target, '[role="menu"]');

    expect(target.querySelector(".more")?.getAttribute("aria-label")).toMatch(/^Actions for /);
    expect(
      [...target.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent?.trim()),
    ).toEqual(["Rename", "Duplicate", "Save as file", "Delete"]);
  });

  it("renames the slideshow from the dialog", async () => {
    const { target } = mountStart(await storeWithShow());
    await whenRendered(target, "ul.grid");

    await chooseFromMenu(target, "Rename");
    const input = (await whenRendered(target, "dialog input")) as HTMLInputElement;
    input.value = "Lisbon";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    click(target, "dialog button", "Rename");

    await showsNames(target, ["Lisbon"]);
  });

  it("duplicates the slideshow next to the original", async () => {
    const { target, toaster } = mountStart(await storeWithShow());
    await whenRendered(target, "ul.grid");
    const [original] = names(target);

    await chooseFromMenu(target, "Duplicate");

    await showsNames(target, [`${original} copy`, original ?? ""]);
    expect(toaster.current?.text).toBe(`Duplicated as “${original} copy”`);
  });

  it("hands the slideshow to the file save", async () => {
    const { target, saved } = mountStart(await storeWithShow());
    await whenRendered(target, "ul.grid");

    await chooseFromMenu(target, "Save as file");

    expect(saved).toEqual(["show"]);
  });

  it("hides the card at once, and undo brings it back with nothing deleted", async () => {
    const store = await storeWithShow();
    const { target, toaster } = mountStart(store);
    await whenRendered(target, "ul.grid");

    await chooseFromMenu(target, "Delete");
    await whenRendered(target, ".hero");
    expect(names(target)).toEqual([]);
    expect(toaster.current?.action?.label).toBe("Undo");
    toaster.act();

    await whenRendered(target, ".card .name");
    expect(await store.listSlideshows()).toHaveLength(1);
  });

  it("deletes the slideshow once its undo toast is dismissed", async () => {
    const store = await storeWithShow();
    const deleted = new Promise<void>((resolve) => {
      const remove = store.deleteSlideshow.bind(store);
      store.deleteSlideshow = async (id) => {
        await remove(id);
        resolve();
      };
    });
    const { target, toaster } = mountStart(store);
    await whenRendered(target, "ul.grid");

    await chooseFromMenu(target, "Delete");
    await whenRendered(target, ".hero");
    expect(await store.listSlideshows()).toHaveLength(1);
    toaster.dismiss();

    await deleted;
    expect(await store.listSlideshows()).toHaveLength(0);
  });
});
