import "../../styles/tokens.css";
import "../../styles/base.css";
import { flushSync } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import type { SkippedFile } from "../../import/picture-import";
import { FocusPass } from "../../library/focus-pass";
import { FakeFocusDetector } from "../../library/testing/fake-focus-detector";
import type { MemoryLibraryStore } from "../../library/testing/memory-store";
import { SkippedFilesHandover } from "../import/skipped-files-handover";
import { buttonNamed, findButtonNamed } from "../testing/by-role";
import { whenRendered } from "../testing/when-rendered";
import { mountRoute, storeWithShow, unmountRoute } from "./slideshow-route-harness";
import { mountWithSetAside, press } from "./testing/set-aside-route-harness";

const SIZES = [
  { width: 320, height: 640 },
  { width: 412, height: 915 },
] as const;
const THEMES = ["light", "dark"] as const;
const LONG_NAME = `${"Sommerurlaub_am_Meer_".repeat(6)}.txt`;

afterEach(() => {
  unmountRoute();
  document.documentElement.removeAttribute("data-theme");
});

function handoverOf(skipped: readonly SkippedFile[]): SkippedFilesHandover {
  const handover = new SkippedFilesHandover();
  handover.keep("show", skipped);
  return handover;
}

const unsupported = (...names: string[]) =>
  names.map((fileName): SkippedFile => ({ fileName, reason: "unsupported" }));

const idleFocusPass = (store: MemoryLibraryStore) =>
  new FocusPass({
    store,
    detector: new FakeFocusDetector(() => ({ kind: "none" })),
    log: () => {},
    reportError: () => {},
  });

async function mountWithSkipped(skippedFiles: SkippedFilesHandover) {
  const store = await storeWithShow();
  const mounted = mountRoute(store, idleFocusPass(store), null, undefined, skippedFiles);
  await whenRendered(mounted.target, ".strip .pick");
  return mounted;
}

const noticeText = (target: HTMLElement) =>
  [...target.querySelectorAll('[role="status"]')]
    .map((notice) => notice.textContent.replace(/\s+/g, " ").trim())
    .join(" | ");

const paragraphs = (target: HTMLElement) =>
  [...target.querySelectorAll('[role="status"] p')].map((paragraph) =>
    paragraph.textContent.replace(/\s+/g, " ").trim(),
  );

describe("the slideshow's screen after an import that left files out", () => {
  it("names the files that were left out and how many pictures are in", async () => {
    const { target } = await mountWithSkipped(
      handoverOf([
        ...unsupported("notizen.txt", "liste.txt"),
        { fileName: "riesig.jpg", reason: "tooLarge" },
      ]),
    );

    expect(paragraphs(target)).toEqual([
      "2 Dateien konnten nicht als Bild gelesen werden und wurden übersprungen: notizen.txt, liste.txt.",
      "1 Bild ist zu groß und wurde übersprungen: riesig.jpg.",
      "Die anderen 2 Bilder sind drin.",
    ]);
  });

  it("shortens a long list to five names and a count", async () => {
    const names = ["a", "b", "c", "d", "e", "f", "g"].map((name) => `${name}.txt`);
    const { target } = await mountWithSkipped(handoverOf(unsupported(...names)));

    expect(noticeText(target)).toContain("a.txt, b.txt, c.txt, d.txt, e.txt und 2 weitere.");
    expect(noticeText(target)).not.toContain("f.txt");
  });

  it("names all of five", async () => {
    const names = ["a", "b", "c", "d", "e"].map((name) => `${name}.txt`);
    const { target } = await mountWithSkipped(handoverOf(unsupported(...names)));

    expect(noticeText(target)).toContain("a.txt, b.txt, c.txt, d.txt, e.txt.");
    expect(noticeText(target)).not.toContain("weitere");
  });

  it("OK forgets them", async () => {
    const handover = handoverOf(unsupported("notizen.txt"));
    const { target } = await mountWithSkipped(handover);

    buttonNamed(target, "OK").click();
    flushSync();

    expect(findButtonNamed(target, "OK")).toBeUndefined();
    expect(target.textContent).not.toContain("notizen.txt");
    expect(handover.groupsOf("show")).toEqual([]);
    expect(document.activeElement).toBe(buttonNamed(target, "Bilder hinzufügen"));
  });

  it("stands above the set-aside notice, and OK moves the focus on to it", async () => {
    const { target } = await mountWithSetAside(undefined, handoverOf(unsupported("notizen.txt")));
    const ok = buttonNamed(target, "OK");
    const look = buttonNamed(target, "Ansehen");
    expect(ok.compareDocumentPosition(look)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

    press(target, "OK");

    expect(document.activeElement).toBe(buttonNamed(target, "Ansehen"));
  });

  for (const theme of THEMES) {
    for (const { width, height } of SIZES) {
      it(`fits a long file name at ${width} px, ${theme}`, async () => {
        await page.viewport(width, height);
        document.documentElement.setAttribute("data-theme", theme);
        const { target } = await mountWithSkipped(handoverOf(unsupported(LONG_NAME)));

        expect(noticeText(target)).toContain(LONG_NAME);
        const { scrollWidth, clientWidth } = document.documentElement;
        expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
      });
    }
  }
});
