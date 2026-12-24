import "../../styles/tokens.css";
import "../../styles/base.css";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import type { MemoryLibraryStore } from "../../library/testing/memory-store";
import { buttonNamed, findButtonNamed } from "../testing/by-role";
import {
  mountWithSetAside,
  NOW,
  press,
  storedIds,
  stripLabels,
  TAKE_IN_S1,
  TAKE_IN_S2,
  whenStripHolds,
} from "./testing/set-aside-route-harness";
import { unmountRoute } from "./slideshow-route-harness";

const SIZES = [
  { width: 320, height: 640 },
  { width: 412, height: 915 },
] as const;
const THEMES = ["light", "dark"] as const;

afterEach(() => {
  unmountRoute();
  document.documentElement.removeAttribute("data-theme");
});

/** As after the claim lapsed and a clean-up ran, but s2 is still stored. */
async function deleteStoredS1(store: MemoryLibraryStore): Promise<void> {
  await store.releaseClaim("set-aside-claim");
  await store.claimMedia("only-s2", NOW, "s2");
  await store.deleteUnreferencedMedia(NOW);
}

const plainSpaces = (element: Element | null | undefined) =>
  element?.textContent.replace(/\s+/g, " ").trim();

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

  it("looks for the focus of the pictures taken in", async () => {
    const { target, lookedAgain } = await mountWithSetAside();

    press(target, "Alle übernehmen");
    await whenStripHolds(target, 4);

    expect(lookedAgain).toEqual(["s1", "s2"]);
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
