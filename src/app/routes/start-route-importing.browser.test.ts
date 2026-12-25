import "../../styles/tokens.css";
import "../../styles/base.css";
import { flushSync } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import OpenNotice from "../glissando-file/OpenNotice.svelte";
import { MemoryLibraryStore } from "../../library/testing/memory-store";
import { mountWithTranslator } from "../testing/mount-with-translator";
import { whenRendered } from "../testing/when-rendered";
import { storeWithShow } from "./slideshow-route-harness";
import { mountStart } from "./testing/start-route-harness";

const REASON = "Warte, bis die Bilder der anderen Diashow da sind.";

let destroy = () => {};
afterEach(() => destroy());

/** An import that runs until `end`. */
function runningImport() {
  const listeners = new Set<() => void>();
  let busy = true;
  return {
    imports: {
      get busy() {
        return busy;
      },
      subscribe: (listener: () => void) => {
        listeners.add(listener);
        listener();
        return () => listeners.delete(listener);
      },
      forget: () => Promise.resolve(),
    },
    become: (next: boolean) => {
      busy = next;
      for (const listener of listeners) listener();
      flushSync();
    },
  };
}

const newSlideshowButtons = () => page.getByRole("button", { name: "Neue Diashow" }).all();

async function expectBlocked(count: number): Promise<void> {
  const buttons = newSlideshowButtons();
  expect(buttons).toHaveLength(count);
  for (const button of buttons) {
    await expect.element(button).toBeDisabled();
    await expect.element(button).toHaveAccessibleDescription(REASON);
  }
}

async function expectOffered(count: number): Promise<void> {
  const buttons = newSlideshowButtons();
  expect(buttons).toHaveLength(count);
  for (const button of buttons) {
    await expect.element(button).toBeEnabled();
    await expect.element(button).not.toHaveAccessibleDescription(REASON);
  }
}

describe("the start screen while the pictures of a slideshow come in", () => {
  it("offers no second new slideshow in the header and the library until they are in", async () => {
    const { imports, become } = runningImport();
    const mounted = mountStart(await storeWithShow(), { runningImports: imports });
    destroy = mounted.destroy;
    await whenRendered(mounted.target, "ul.grid");

    await expectBlocked(2);
    become(false);
    await expectOffered(2);
  });

  it("shows the slideshow as it is once its pictures are in", async () => {
    const { imports, become } = runningImport();
    const store = await storeWithShow();
    const mounted = mountStart(store, { runningImports: imports });
    destroy = mounted.destroy;
    await expect.element(page.getByRole("button", { name: /^Juli 2025 2 Bilder/ })).toBeVisible();
    await store.updateSlideshowWith("show", (show) => ({
      ...show,
      title: "Sommer 2025",
      pictures: show.pictures.slice(0, 1),
    }));

    become(false);

    await expect.element(page.getByRole("button", { name: /^Sommer 2025 1 Bild/ })).toBeVisible();
  });

  it("shows what the library holds as soon as pictures start to come in", async () => {
    const { imports, become } = runningImport();
    become(false);
    const store = await storeWithShow();
    destroy = mountStart(store, { runningImports: imports }).destroy;
    await expect.element(page.getByRole("button", { name: /^Juli 2025 2 Bilder/ })).toBeVisible();
    await store.updateSlideshowWith("show", (show) => ({ ...show, title: "Sommer 2025" }));

    become(true);

    await expect.element(page.getByRole("button", { name: /^Sommer 2025/ })).toBeVisible();
  });

  it("offers none in an empty library's welcome either", async () => {
    const { imports, become } = runningImport();
    const mounted = mountStart(new MemoryLibraryStore(), { runningImports: imports });
    destroy = mounted.destroy;
    await whenRendered(mounted.target, ".hero");

    await expectBlocked(1);
    become(false);
    await expectOffered(1);
  });

  it("offers none beside a file that is no slideshow", async () => {
    const props = {
      notice: { origin: "library", fileName: "x.zip", problem: { kind: "foreign" } } as const,
      onPick: () => {},
      onCreate: () => {},
      onReload: () => {},
      onDismiss: () => {},
    };
    destroy = mountWithTranslator(OpenNotice, { ...props, createBlocked: true }).destroy;
    await expectBlocked(1);
    destroy();

    destroy = mountWithTranslator(OpenNotice, props).destroy;
    await expectOffered(1);
  });
});
