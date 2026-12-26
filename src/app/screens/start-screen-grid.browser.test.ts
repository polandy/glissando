import "../../styles/tokens.css";
import "../../styles/base.css";
import { createRawSnippet } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import type { SlideshowSearch } from "../../library/focus-pass";
import { mountWithTranslator } from "../testing/mount-with-translator";
import StartScreen from "./StartScreen.svelte";
import type { ServerShelf, SlideshowSummary } from "./view-models";

// A transparent pixel stands in for the covers.
const PIXEL = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
const PHONES = [
  [320, 640],
  [412, 915],
] as const;
const THEMES = ["light", "dark"] as const;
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

async function mountStart(
  width: number,
  height: number,
  theme: string,
  server: ServerShelf | null = null,
  focusSearches: ReadonlyMap<string, SlideshowSearch> = new Map(),
): Promise<void> {
  await page.viewport(width, height);
  document.documentElement.setAttribute("data-theme", theme);
  destroy = mountWithTranslator(StartScreen, {
    slideshows: [
      summary("lake", "Sommerferien am Bodensee"),
      summary("hike", "Wanderung"),
      summary("rain", "Regen"),
    ],
    server,
    focusSearches,
    serverFocusSearches: new Map(),
    updateWaiting: false,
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

  it("keeps the cover inside its card while only the card beside it is still searched at 320 px", async () => {
    const searching = { done: 1, total: 2, failed: 0, again: false };
    await mountStart(320, 640, theme, null, new Map([["lake", searching]]));
    await expect.element(page.getByText(/Motive werden gesucht/).first()).toBeVisible();

    const card = show(/^Wanderung/).element();
    expect(card.querySelector(".search")).toBeNull();
    for (const part of card.querySelectorAll(".cover, .meta")) {
      expect(part.getBoundingClientRect().right, part.className).toBeLessThanOrEqual(
        card.getBoundingClientRect().right,
      );
    }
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

  it("shows the whole word Server on a server card at 320 px", async () => {
    await mountStart(320, 640, theme, {
      slideshows: [summary("iceland", "Island")],
      offline: false,
    });
    const chip = page.getByText("Server", { exact: true });
    await expect.element(chip).toBeVisible();

    const chipElement = chip.element();
    expect(chipElement.scrollWidth).toBeLessThanOrEqual(chipElement.clientWidth);
    expect(chipElement.getBoundingClientRect().right).toBeLessThanOrEqual(
      box(show(/Island/)).right,
    );
    expectNoSidewaysScroll();
  });

  it.each(PHONES)(
    "makes the new-slideshow card as tall as its row at %i px",
    async (width, height) => {
      await mountStart(width, height, theme);
      const create = page.getByRole("main").getByRole("button", { name: "Neue Diashow" });
      const neighbour = page.getByRole("button", { name: /^Regen/ }).first();
      await expect.element(create).toBeVisible();

      expect(box(create).top).toBe(box(neighbour).top);
      expect(box(create).height).toBe(box(neighbour).height);
    },
  );
});
