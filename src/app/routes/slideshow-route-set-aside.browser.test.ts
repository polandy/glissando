import "../../styles/tokens.css";
import "../../styles/base.css";
import { flushSync } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { FocusPass } from "../../library/focus-pass";
import { FakeFocusDetector } from "../../library/testing/fake-focus-detector";
import type { MemoryLibraryStore } from "../../library/testing/memory-store";
import { SetAsideHandover } from "../import/set-aside-handover";
import { buttonNamed, findButtonNamed } from "../testing/by-role";
import { storedPicture } from "../testing/picture-fixtures";
import { whenRendered } from "../testing/when-rendered";
import { mountRoute, storeWithShow, unmountRoute } from "./slideshow-route-harness";

const NOW = new Date("2026-10-08T12:00:00Z");
const takenOn = (id: string, day: number) =>
  storedPicture(id, { capturedAt: `2025-07-0${day}T10:00:00Z` });
const TAKE_IN_S1 = "Bild vom 02.07.2025 um 10:00:00 übernehmen";
const TAKE_IN_S2 = "Bild vom 04.07.2025 um 10:00:00 übernehmen";
const SIZES = [
  { width: 320, height: 640 },
  { width: 412, height: 915 },
] as const;
const THEMES = ["light", "dark"] as const;

afterEach(() => {
  unmountRoute();
  document.documentElement.removeAttribute("data-theme");
});

/** The slideshow of 1 and 3 July, with s1 (2 July, similar) and s2 (4 July, blurry) set aside. */
async function mountWithSetAside(
  prepare: (store: MemoryLibraryStore) => Promise<void> = () => Promise.resolve(),
) {
  const store = await storeWithShow();
  const show = await store.getSlideshow("show");
  await store.saveSlideshow({ ...show, pictures: [takenOn("a", 1), takenOn("b", 3)] });
  for (const id of ["s1", "s2"]) {
    await store.putPicture(id, { display: new Blob([]), thumbnail: new Blob([]) });
  }
  const errors: unknown[] = [];
  const setAside = new SetAsideHandover({
    store,
    newId: () => "set-aside-claim",
    now: () => NOW,
    reportError: (error) => errors.push(error),
  });
  await setAside.keep("show", [
    { kind: "similar", keptId: "a", pictures: [takenOn("s1", 2)] },
    { kind: "blurry", pictures: [takenOn("s2", 4)] },
  ]);
  await prepare(store);
  const focusPass = new FocusPass({
    store,
    detector: new FakeFocusDetector(() => ({ kind: "none" })),
    log: () => {},
    reportError: () => {},
  });
  const mounted = mountRoute(store, focusPass, null, setAside);
  await whenRendered(mounted.target, ".strip .pick");
  return { ...mounted, store, setAside };
}

/** As after the claim lapsed and a clean-up ran, but s2 is still stored. */
async function deleteStoredS1(store: MemoryLibraryStore): Promise<void> {
  await store.releaseClaim("set-aside-claim");
  await store.claimMedia("only-s2", NOW, "s2");
  await store.deleteUnreferencedMedia(NOW);
}

function press(target: HTMLElement, name: string): void {
  buttonNamed(target, name).click();
  flushSync();
}

/** Resolves once the strip holds a picture in place `position`. */
const whenStripHolds = (target: HTMLElement, position: number) =>
  whenRendered(target, `.strip img[alt^="Bild ${position},"]`);

/** Each strip picture's number and date. */
const stripLabels = (target: HTMLElement) =>
  [...target.querySelectorAll<HTMLImageElement>(".strip .pick img")].map(({ alt }) =>
    alt.replace(/^Bild (\d+), aufgenommen am ([\d.]+).*$/, "$1 $2"),
  );

const plainSpaces = (element: Element | null | undefined) =>
  element?.textContent.replace(/\s+/g, " ").trim();

const storedIds = async (store: MemoryLibraryStore) =>
  (await store.getSlideshow("show")).pictures.map(({ id }) => id);

const openSheet = () => document.querySelector("dialog[open]");

function expectNoSidewaysScrolling(size: string): void {
  const { scrollWidth, clientWidth } = document.documentElement;
  expect(scrollWidth, size).toBeLessThanOrEqual(clientWidth);
}

describe("the slideshow's screen after an import that set pictures aside", () => {
  it("says how many pictures were set aside", async () => {
    const { target } = await mountWithSetAside();

    expect(target.textContent).toContain(
      "2 Bilder beiseitegelegt, weil sie unscharf sind oder fast gleich wie ein schärferes. Sie sind nicht in der Diashow.",
    );
  });

  it("Ansehen opens the sheet with the pictures", async () => {
    const { target } = await mountWithSetAside();

    press(target, "Ansehen");

    const sheet = openSheet();
    expect(plainSpaces(sheet?.querySelector("h2"))).toContain("Beiseitegelegt · 2");
    expect(sheet?.querySelectorAll("h2")).toHaveLength(1);
    const tiles = [...(sheet?.querySelectorAll("li") ?? [])].map(plainSpaces);
    expect(tiles).toEqual(["10:00:00 Behalten", "10:00:00 Ähnlich", "10:00:00 Unscharf"]);

    press(target, "Fertig");
    expect(openSheet()).toBeNull();
    expect(document.activeElement).toBe(buttonNamed(target, "Ansehen"));
  });

  it("+ takes one in at its place by date and lowers the count", async () => {
    const { target, store } = await mountWithSetAside();
    press(target, "Ansehen");

    press(target, TAKE_IN_S1);
    await whenStripHolds(target, 3);

    expect(stripLabels(target)).toEqual(["1 01.07.2025", "2 02.07.2025", "3 03.07.2025"]);
    expect(await storedIds(store)).toEqual(["a", "s1", "b"]);
    expect(plainSpaces(openSheet()?.querySelector("h2"))).toContain("Beiseitegelegt · 1");
    expect(target.textContent).toContain("1 Bild beiseitegelegt, weil es unscharf ist");
    expect(document.activeElement).toBe(buttonNamed(target, TAKE_IN_S2));
  });

  it("closes the sheet and the notice once the last one is taken in", async () => {
    const { target } = await mountWithSetAside();
    press(target, "Ansehen");
    press(target, TAKE_IN_S1);
    await whenStripHolds(target, 3);

    press(target, TAKE_IN_S2);
    await whenStripHolds(target, 4);

    expect(openSheet()).toBeNull();
    expect(findButtonNamed(target, "Ansehen")).toBeUndefined();
    expect(document.activeElement).toBe(buttonNamed(target, "Bilder hinzufügen"));
  });

  it("Alle übernehmen takes all in and removes the notice", async () => {
    const { target, store } = await mountWithSetAside();

    press(target, "Alle übernehmen");
    await whenStripHolds(target, 4);

    expect(await storedIds(store)).toEqual(["a", "s1", "b", "s2"]);
    expect(target.textContent).not.toContain("beiseitegelegt");
  });

  it("Rückgängig takes the picture out again and puts it back into the list, still claimed", async () => {
    const { target, store, toaster } = await mountWithSetAside();
    press(target, "Alle übernehmen");
    await whenStripHolds(target, 4);
    expect(toaster.current?.text).toBe("2 Bilder hinzugefügt");

    toaster.current?.action?.run();
    flushSync();

    expect(stripLabels(target)).toEqual(["1 01.07.2025", "2 03.07.2025"]);
    expect(target.textContent).toContain("2 Bilder beiseitegelegt");
    await store.deleteUnreferencedMedia(NOW);
    await expect(store.thumbnailBlob("s1")).resolves.toBeInstanceOf(Blob);
  });

  it("releases the claim once everything is taken in and can no longer be undone", async () => {
    const { target, store, toaster, setAside } = await mountWithSetAside();
    press(target, "Alle übernehmen");
    await whenStripHolds(target, 4);

    const release = store.releaseClaim.bind(store);
    const released = new Promise<readonly string[]>((resolve) => {
      store.releaseClaim = async (claimId) => {
        const storedBefore = await storedIds(store);
        await release(claimId);
        resolve(storedBefore);
      };
    });

    toaster.show({ text: "Etwas anderes", tone: "info" });

    // The stored slideshow must hold the pictures before nothing else protects them.
    expect(await released).toEqual(["a", "s1", "b", "s2"]);
    setAside.putBack("show", ["s1"]);
    expect(setAside.groupsOf("show")).toEqual([]);
  });

  it("skips a picture whose stored file is gone and corrects the count", async () => {
    const { target, store, errors, toaster } = await mountWithSetAside();
    await deleteStoredS1(store);

    press(target, "Alle übernehmen");
    await whenStripHolds(target, 3);

    expect(await storedIds(store)).toEqual(["a", "b", "s2"]);
    expect(toaster.current?.text).toBe("1 Bild hinzugefügt");
    expect(target.textContent).not.toContain("beiseitegelegt");
    expect(errors).toEqual([]);
  });

  it("does not offer a picture that was gone before the screen opened", async () => {
    const { target, errors } = await mountWithSetAside(deleteStoredS1);

    expect(target.textContent).toContain("1 Bild beiseitegelegt");
    expect(errors).toEqual([]);
  });

  it("✕ forgets them", async () => {
    const { target, store, setAside } = await mountWithSetAside();
    expect(target.textContent).toContain("2 Bilder beiseitegelegt");

    press(target, "Ausblenden");

    expect(target.textContent).not.toContain("beiseitegelegt");
    expect(setAside.groupsOf("show")).toEqual([]);
    await store.deleteUnreferencedMedia(NOW);
    await expect(store.thumbnailBlob("s1")).rejects.toThrow();
  });

  it.each(THEMES)("never scrolls sideways on a phone, %s theme", async (theme) => {
    document.documentElement.setAttribute("data-theme", theme);
    const { target } = await mountWithSetAside();
    for (const { width, height } of SIZES) {
      await page.viewport(width, height);
      expect(target.textContent).toContain("2 Bilder beiseitegelegt");
      expectNoSidewaysScrolling(`the screen at ${width}`);
      press(target, "Ansehen");
      const sheet = openSheet();
      expect(sheet?.scrollWidth, `the sheet at ${width}`).toBe(sheet?.clientWidth);
      expectNoSidewaysScrolling(`with the sheet at ${width}`);
      press(target, "Fertig");
    }
  });
});
