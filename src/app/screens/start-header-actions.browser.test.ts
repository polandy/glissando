import "../../styles/tokens.css";
import "../../styles/base.css";
import { createRawSnippet } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { mountWithTranslator } from "../testing/mount-with-translator";
import StartHeaderActions from "./StartHeaderActions.svelte";
import StartScreen from "./StartScreen.svelte";

let destroy = () => {};
afterEach(() => {
  destroy();
  destroy = () => {};
  document.documentElement.removeAttribute("data-theme");
});

function mountActions(props: { updateWaiting: boolean; showNew: boolean }): void {
  destroy = mountWithTranslator(StartHeaderActions, {
    ...props,
    onSettings: () => {},
    onCreate: () => {},
  }).destroy;
}

const gear = () => page.getByRole("button", { name: "Einstellungen", exact: true });
const create = () => page.getByRole("button", { name: "Neue Diashow" });

describe("StartHeaderActions", () => {
  it("offers Einstellungen and Neue Diashow", async () => {
    mountActions({ updateWaiting: false, showNew: true });
    await expect.element(gear()).toBeInTheDocument();
    await expect.element(create()).toBeInTheDocument();
  });

  it("leaves Neue Diashow out when it is not wanted", async () => {
    mountActions({ updateWaiting: false, showNew: false });
    await expect.element(gear()).toBeInTheDocument();
    expect(create().query()).toBeNull();
  });

  it("names the gear by the waiting update", async () => {
    mountActions({ updateWaiting: true, showNew: true });
    await expect
      .element(page.getByRole("button", { name: "Einstellungen · neue Version bereit" }))
      .toBeInTheDocument();
  });
});

function mountStart(server: { slideshows: never[]; offline: boolean } | null) {
  return mountWithTranslator(StartScreen, {
    slideshows: [],
    server,
    focusSearches: new Map(),
    serverFocusSearches: new Map(),
    updateWaiting: true,
    onCreate: () => {},
    today: "2025-12-01T10:00:00Z",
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
    statusBar: createRawSnippet(() => ({ render: () => "<footer></footer>" })),
  });
}

const VIEWPORTS = [
  [320, 640],
  [360, 800],
  [390, 844],
  [412, 915],
  [1194, 834],
] as const;

describe.each(["light", "dark"])("the library header, %s theme", (theme) => {
  it.each(VIEWPORTS)("does not scroll sideways at %i × %i", async (width, height) => {
    await page.viewport(width, height);
    document.documentElement.setAttribute("data-theme", theme);
    const mounted = mountStart({ slideshows: [], offline: false });
    destroy = mounted.destroy;
    await expect.element(create().first()).toBeInTheDocument();

    const root = document.documentElement;
    expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
    const past = [...mounted.target.querySelectorAll("*")].filter(
      (element) => element.getBoundingClientRect().right > root.clientWidth,
    );
    expect(past).toEqual([]);
  });
});

describe("the library header while the library loads", () => {
  it.each(VIEWPORTS)(
    "keeps the gear in place when New slideshow appears at %i × %i",
    async (width, height) => {
      await page.viewport(width, height);
      const gearRight = (target: HTMLElement): number => {
        const button = target.querySelector<HTMLElement>("button.gear");
        if (button === null) throw new Error("the gear is missing");
        return button.getBoundingClientRect().right;
      };
      const hasCreate = (target: HTMLElement) =>
        target.querySelector(".actions .btn.primary") !== null;

      const loading = mountStart(null);
      expect(hasCreate(loading.target)).toBe(false);
      const before = gearRight(loading.target);
      loading.destroy();

      const loaded = mountStart({ slideshows: [], offline: false });
      destroy = loaded.destroy;
      expect(hasCreate(loaded.target)).toBe(true);
      expect(gearRight(loaded.target)).toBe(before);
    },
  );
});
