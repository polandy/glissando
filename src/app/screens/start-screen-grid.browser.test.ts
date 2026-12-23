import "../../styles/tokens.css";
import "../../styles/base.css";
import { createRawSnippet } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { mountWithTranslator } from "../testing/mount-with-translator";
import SlideshowCard from "./SlideshowCard.svelte";
import StartScreen from "./StartScreen.svelte";
import type { SlideshowSummary } from "./view-models";

// A transparent pixel stands in for the covers.
const PIXEL = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
const PHONES = [
  [320, 640],
  [412, 915],
] as const;
const THEMES = ["light", "dark"] as const;
/** A card's width on a 320 px screen: two columns, 16 px side padding, a 12 px gap. */
const CARD_WIDTH_AT_320 = 138;
const CHIP_TO_MENU_GAP = 8;

let destroy = () => {};
afterEach(() => {
  destroy();
  destroy = () => {};
  document.documentElement.removeAttribute("data-theme");
});

const summary = (id: string, title: string): SlideshowSummary => ({
  id,
  title,
  coverUrls: [PIXEL],
  pictureCount: 140,
  durationSeconds: 3800,
  hasMusic: true,
  createdAt: "2025-06-01T00:00:00Z",
});

async function mountStart(width: number, height: number, theme: string): Promise<void> {
  await page.viewport(width, height);
  document.documentElement.setAttribute("data-theme", theme);
  destroy = mountWithTranslator(StartScreen, {
    slideshows: [summary("lake", "Sommerferien am Bodensee"), summary("hike", "Wanderung")],
    server: null,
    focusSearches: new Map(),
    serverFocusSearches: new Map(),
    updateWaiting: false,
    onCreate: () => {},
    today: "2025-12-01T10:00:00Z",
    onOpen: () => {},
    onSettings: () => {},
    onOpenFile: () => {},
    notice: null,
    onDismissNotice: () => {},
    onReload: () => {},
    onSetUpFrame: () => {},
    onHideFrameCard: () => {},
    statusBar: createRawSnippet(() => ({ render: () => "<footer></footer>" })),
  }).destroy;
}

const show = (title: RegExp) => page.getByRole("button", { name: title }).first();
const box = (locator: ReturnType<typeof show>) => locator.element().getBoundingClientRect();

function expectNoSidewaysScroll(): void {
  const root = document.documentElement;
  expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
}

describe.each(THEMES)("the library's cards on a phone, %s theme", (theme) => {
  it.each(PHONES)("puts two cards in a row at %i px", async (width, height) => {
    await mountStart(width, height, theme);
    await expect.element(show(/^Sommerferien/)).toBeVisible();

    const first = box(show(/^Sommerferien/));
    const second = box(show(/^Wanderung/));
    expect(second.top).toBe(first.top);
    expect(second.left).toBeGreaterThan(first.right);
    expect(second.right).toBeLessThanOrEqual(width);
    expectNoSidewaysScroll();
  });

  it("gives the cover the whole width of its grid cell at 320 px", async () => {
    await mountStart(320, 640, theme);
    await expect.element(show(/^Sommerferien/)).toBeVisible();

    const card = show(/^Sommerferien/).element();
    const cell = card.closest("li")?.getBoundingClientRect().width;
    expect(card.getBoundingClientRect().width).toBe(cell);
  });

  it("keeps the name on one line and wraps the facts inside the card at 320 px", async () => {
    await mountStart(320, 640, theme);
    await expect.element(show(/^Sommerferien/)).toBeVisible();

    const card = box(show(/^Sommerferien/));
    const name = page.getByText("Sommerferien am Bodensee", { exact: true }).element();
    const count = page.getByText("140 Bilder", { exact: true }).first().element();
    const music = page.getByRole("img", { name: "mit Musik" }).first().element();
    expect(getComputedStyle(name).textOverflow).toBe("ellipsis");
    expect(name.scrollWidth).toBeGreaterThan(name.clientWidth);
    expect(music.getBoundingClientRect().top).toBeGreaterThan(count.getBoundingClientRect().top);
    expect(music.getBoundingClientRect().right).toBeLessThanOrEqual(card.right);
  });

  it("keeps the chip and the menu button apart on a 320 px screen", async () => {
    await page.viewport(320, 640);
    document.documentElement.setAttribute("data-theme", theme);
    const mounted = mountWithTranslator(SlideshowCard, {
      slideshow: summary("lake", "Sommerferien am Bodensee"),
      today: "2025-12-01T10:00:00Z",
      onServer: true,
      menu: {
        onRename: () => {},
        onDuplicate: () => {},
        onSaveAsFile: () => {},
        onDelete: () => {},
      },
      onOpen: () => {},
    });
    mounted.target.style.width = `${String(CARD_WIDTH_AT_320)}px`;
    destroy = mounted.destroy;
    const chip = page.getByText("Server", { exact: true });
    const menu = page.getByRole("button", { name: /Sommerferien am Bodensee/ }).last();
    await expect.element(chip).toBeVisible();
    await expect.element(menu).toBeVisible();

    const chipBox = chip.element().getBoundingClientRect();
    const menuBox = menu.element().getBoundingClientRect();
    expect(menuBox.width).toBe(44);
    expect(menuBox.left - chipBox.right).toBeGreaterThanOrEqual(CHIP_TO_MENU_GAP);
    expect(getComputedStyle(chip.element()).textOverflow).toBe("ellipsis");
    expect(chip.element().scrollWidth).toBeGreaterThan(chip.element().clientWidth);
    expectNoSidewaysScroll();
  });
});
