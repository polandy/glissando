import "../../styles/tokens.css";
import "../../styles/base.css";
import { createRawSnippet } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import type { NewSlideshowProblem } from "../start/new-slideshow-state";
import { mountWithTranslator } from "../testing/mount-with-translator";
import StartScreen from "./StartScreen.svelte";
import type { SlideshowSummary } from "./view-models";

const MAX_VIDEO_BYTES = 1_000_000_000;
const NO_VIDEO = { refused: [], maxVideoBytes: MAX_VIDEO_BYTES };
const BRINGING_IN = "Deine Bilder kommen herein …";
// A transparent pixel stands in for the cover.
const PIXEL = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
const LAKE: SlideshowSummary = {
  id: "lake",
  title: "Sommer am See",
  coverUrls: [PIXEL],
  pictureCount: 40,
  durationSeconds: 200,
  hasMusic: false,
};

let destroy = () => {};
afterEach(() => {
  destroy();
  destroy = () => {};
  document.documentElement.removeAttribute("data-theme");
});

function mountStart({
  slideshows = [LAKE],
  bringingIn = false,
  problem = null,
}: {
  slideshows?: readonly SlideshowSummary[];
  bringingIn?: boolean;
  problem?: NewSlideshowProblem | null;
} = {}) {
  const calls: string[] = [];
  destroy = mountWithTranslator(StartScreen, {
    slideshows,
    focusSearches: new Map(),
    serverFocusSearches: new Map(),
    onCreate: () => {},
    newSlideshow: { bringingIn, problem, onDismissProblem: () => calls.push("dismiss") },
    today: "2025-12-01T10:00:00Z",
    onOpen: () => {},
    updateWaiting: false,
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
  return calls;
}

/** At both phone widths, in light and in dark. */
async function expectNoSidewaysScroll(): Promise<void> {
  for (const [width, height] of [
    [320, 640],
    [412, 915],
  ] as const) {
    await page.viewport(width, height);
    for (const theme of ["light", "dark"]) {
      document.documentElement.setAttribute("data-theme", theme);
      const { scrollWidth, clientWidth } = document.documentElement;
      expect(scrollWidth, `${width} px, ${theme}`).toBeLessThanOrEqual(clientWidth);
    }
  }
}

describe("the library while the first picture of a new slideshow comes in", () => {
  it("keeps its slideshows and shows the New slideshow card busy", async () => {
    mountStart({ bringingIn: true });

    const card = page.getByRole("main").getByRole("button", { name: BRINGING_IN });
    await expect.element(card).toHaveAttribute("aria-busy", "true");
    await expect.element(card).toBeDisabled();
    await expect.element(page.getByRole("button", { name: /^Sommer am See/ })).toBeVisible();
    await expect
      .element(page.getByRole("banner").getByRole("button", { name: "Neue Diashow" }))
      .toBeDisabled();
    await expectNoSidewaysScroll();
  });

  it("shows the welcome's button busy in an empty library", async () => {
    mountStart({ slideshows: [], bringingIn: true });

    const button = page.getByRole("button", { name: BRINGING_IN });
    await expect.element(button).toHaveAttribute("aria-busy", "true");
    await expect.element(button).toBeDisabled();
    await expectNoSidewaysScroll();
  });
});

describe("the library when no slideshow was made", () => {
  it.each<{ problem: NewSlideshowProblem; text: string }>([
    {
      problem: { kind: "nothingReadable", count: 1, ...NO_VIDEO },
      text: "Die Datei ließ sich nicht als Bild lesen. Es wurde keine Diashow angelegt.",
    },
    {
      problem: { kind: "nothingReadable", count: 3, ...NO_VIDEO },
      text: "Keine der 3 Dateien ließ sich als Bild lesen. Es wurde keine Diashow angelegt.",
    },
    {
      problem: { kind: "storageFull" },
      text: "Nicht genug Speicherplatz. Es passen nicht alle Bilder auf dieses Gerät. Es wurde keine Diashow angelegt.",
    },
    {
      problem: {
        kind: "nothingReadable",
        count: 0,
        refused: [{ fileName: `${"Sommerurlaub_".repeat(8)}.mp4`, reason: "videoTooShort" }],
        maxVideoBytes: MAX_VIDEO_BYTES,
      },
      text: `„${"Sommerurlaub_".repeat(8)}.mp4“ ist kürzer als 0,5 s und wird nicht übernommen. Es wurde keine Diashow angelegt.`,
    },
    {
      problem: { kind: "unexpected" },
      text: "Etwas ist schiefgegangen. Bitte versuche es noch einmal.",
    },
  ])("says why until dismissed: $text", async ({ problem, text }) => {
    const calls = mountStart({ problem });

    const notice = page.getByRole("alert");
    await expect.element(notice).toHaveTextContent(text);
    await expectNoSidewaysScroll();
    await notice.getByRole("button", { name: "Ausblenden" }).click();
    expect(calls).toEqual(["dismiss"]);
  });
});
