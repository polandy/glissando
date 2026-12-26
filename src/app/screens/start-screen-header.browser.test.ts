import "../../styles/tokens.css";
import "../../styles/base.css";
import { createRawSnippet } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { mountWithTranslator } from "../testing/mount-with-translator";
import StartScreen from "./StartScreen.svelte";

let destroy = () => {};
afterEach(() => {
  destroy();
  destroy = () => {};
  document.documentElement.removeAttribute("data-theme");
});

async function mountStart(width: number, height: number, theme: string): Promise<void> {
  await page.viewport(width, height);
  document.documentElement.setAttribute("data-theme", theme);
  destroy = mountWithTranslator(StartScreen, {
    slideshows: [],
    server: { slideshows: [], offline: false },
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
  }).destroy;
}

const header = () => page.getByRole("banner");
const create = () => header().getByRole("button", { name: "Neue Diashow", exact: true });
const gear = () => header().getByRole("button", { name: /^Einstellungen/ });
const wordmark = () => header().getByText("Glissando", { exact: true });

function intersect(first: DOMRect, second: DOMRect): boolean {
  return (
    first.left < second.right &&
    second.left < first.right &&
    first.top < second.bottom &&
    second.top < first.bottom
  );
}

function expectNoSidewaysScroll(): void {
  const root = document.documentElement;
  expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
}

describe.each(["light", "dark"])("the library header on a phone, %s theme", (theme) => {
  it.each([
    [320, 640],
    [412, 915],
  ])("keeps wordmark, gear and the Neu button apart at %i px", async (width, height) => {
    await mountStart(width, height, theme);

    await expect.element(create()).toBeVisible();
    await expect.element(header().getByText("Neu", { exact: true })).toBeVisible();
    await expect.element(header().getByText("Neue Diashow", { exact: true })).not.toBeVisible();

    const boxes = [wordmark(), gear(), create()].map((part) =>
      part.element().getBoundingClientRect(),
    );
    const [mark, settings, button] = boxes as [DOMRect, DOMRect, DOMRect]; // cast: three parts above
    expect(intersect(mark, settings)).toBe(false);
    expect(intersect(mark, button)).toBe(false);
    expect(intersect(settings, button)).toBe(false);
    expect(button.right).toBeLessThanOrEqual(width);
    expectNoSidewaysScroll();
  });
});

describe.each(["light", "dark"])("the library header above 720 px, %s theme", (theme) => {
  it("shows the full label", async () => {
    await mountStart(1194, 834, theme);

    await expect.element(header().getByText("Neue Diashow", { exact: true })).toBeVisible();
    await expect.element(create()).toBeVisible();
    await expect.element(header().getByText("Neu", { exact: true })).not.toBeVisible();
    expectNoSidewaysScroll();
  });
});
