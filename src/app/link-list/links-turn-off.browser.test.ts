import { flushSync } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page, server } from "vitest/browser";
import { ServerLibraryNotFoundError } from "../../server-library/server-library-client";
import { emulateReducedMotion } from "../whatsnew/testing/reduced-motion";
import { AUTUMN, GARDEN, LAKE } from "./testing/fake-link-list-api";
import { mountLinks, unmountLinks } from "./testing/links-step-harness";

/** Firefox and WebKit cannot turn reduced motion on per test; Chromium can. */
const canEmulate = server.browser === "chromium";

afterEach(async () => {
  unmountLinks();
  if (canEmulate) await emulateReducedMotion(false);
});

const OFF_LAKE = "Link zu „Sommer am See“ ausschalten";
const OFF_AUTUMN = "Link zu „Wanderung im Herbst“ ausschalten";
const OFF_GARDEN = "Link zu „Geburtstag im Garten“ ausschalten";

async function openThree(options: Parameters<typeof mountLinks>[1] = {}) {
  const list = mountLinks([LAKE, AUTUMN, GARDEN], options);
  await list.open();
  return list;
}

describe("Turn off link in the list of links (share_link/LINK_LIST.md)", () => {
  it("asks first, with the focus on Cancel, and Esc leaves the link on", async () => {
    const { press, confirm, sheet, api, button, settle } = await openThree();

    await press(OFF_LAKE);
    expect(confirm()?.querySelector("h3")?.textContent).toBe("Link ausschalten?");
    expect(confirm()?.textContent).toContain("kann „Sommer am See“ dann nicht mehr ansehen.");
    expect(confirm()?.textContent).toContain("Das lässt sich nicht rückgängig machen.");
    expect(document.activeElement?.textContent.trim()).toBe("Abbrechen");

    confirm()?.dispatchEvent(new Event("cancel", { cancelable: true }));
    await settle();

    expect(confirm()).toBeNull();
    expect(sheet().open).toBe(true);
    expect(document.activeElement).toBe(button(OFF_LAKE));
    expect(api.unshared).toEqual([]);
  });

  it("stays open on a tap beside it", async () => {
    const { press, confirm } = await openThree();
    await press(OFF_LAKE);

    confirm()?.click();
    flushSync();

    expect(confirm()?.open).toBe(true);
  });

  it("takes the row away, says so and moves the focus to the next row", async () => {
    const { turnOff, leftTitles, texts, toast, button, api, remembered } = await openThree({
      mine: ["lake"],
    });

    await turnOff("Sommer am See");

    expect(document.activeElement).toBe(button(OFF_AUTUMN));
    expect(toast()?.getAttribute("role")).toBe("status");
    expect(toast()?.textContent).toContain("Link ausgeschaltet");
    expect(texts(".summary")).toEqual(["2 Links · 266 MB auf deinem Glissando-Server"]);
    expect(await leftTitles()).toEqual(["Wanderung im Herbst", "Geburtstag im Garten"]);
    expect(api.unshared).toEqual(["lake"]);
    expect([...remembered]).toEqual([]);
  });

  it.skipIf(!canEmulate)("takes the row away at once under reduced motion", async () => {
    await emulateReducedMotion(true);
    const { turnOff, titles, toast } = await openThree();

    await turnOff("Sommer am See");

    expect(toast()?.textContent).toContain("Link ausgeschaltet");
    expect(titles()).toEqual(["Wanderung im Herbst", "Geburtstag im Garten"]);
  });

  it("moves the focus from the last link that is on to the first expired one", async () => {
    const { turnOff, button } = await openThree();

    await turnOff("Wanderung im Herbst");

    expect(document.activeElement).toBe(button(OFF_GARDEN));
  });

  it("moves the focus to the row before when the last one goes", async () => {
    const { turnOff, button } = await openThree();

    await turnOff("Geburtstag im Garten");

    expect(document.activeElement).toBe(button(OFF_AUTUMN));
  });

  it("moves the focus to the heading once the list is empty", async () => {
    const { open, turnOff, texts } = mountLinks([LAKE]);
    await open();

    await turnOff("Sommer am See");

    expect(texts(".empty h3")).toEqual(["Hier stehen deine Links"]);
    expect(document.activeElement?.tagName).toBe("H2");
    expect(document.activeElement?.textContent).toBe("Links");
  });

  it("counts a link that is already gone as turned off", async () => {
    const { api, turnOff, leftTitles, toast } = await openThree();
    api.failWith = new ServerLibraryNotFoundError("DELETE");

    await turnOff("Sommer am See");

    expect(toast()?.textContent).toContain("Link ausgeschaltet");
    expect(await leftTitles()).toEqual(["Wanderung im Herbst", "Geburtstag im Garten"]);
  });

  it("keeps the row when the server fails, and Erneut turns it off after all", async () => {
    const { api, turnOff, titles, toast, button, settle, leftTitles } = await openThree();
    api.down = true;
    await turnOff("Sommer am See");
    expect(toast()?.getAttribute("role")).toBe("alert");
    expect(toast()?.textContent).toContain("Link nicht ausgeschaltet. Er funktioniert weiter.");
    expect(titles()).toHaveLength(3);
    expect(document.activeElement).toBe(button(OFF_LAKE));

    api.down = false;
    toast()?.querySelector<HTMLButtonElement>(".action")?.click();
    await settle();

    expect(toast()?.textContent).toContain("Link ausgeschaltet");
    expect(await leftTitles()).toEqual(["Wanderung im Herbst", "Geburtstag im Garten"]);
    expect(document.activeElement).toBe(button(OFF_AUTUMN));
  });

  it("puts Cancel and Turn off side by side on a phone", async () => {
    await page.viewport(390, 844);
    const { press, confirm } = await openThree();

    await press(OFF_LAKE);

    const [cancel, off] = [...(confirm()?.querySelectorAll("button") ?? [])];
    expect(cancel?.getBoundingClientRect().top).toBe(off?.getBoundingClientRect().top);
    expect(off?.getBoundingClientRect().top).toBeGreaterThan(0);
  });

  it("shows on the button that it is working, sends once and cannot be cancelled", async () => {
    const { api, press, confirm, settle } = await openThree();
    await press(OFF_LAKE);
    const [cancel, off] = [...(confirm()?.querySelectorAll("button") ?? [])];
    const before = off?.getBoundingClientRect().width;
    const release = api.hold();

    off?.click();
    flushSync();
    expect(off?.innerText.trim()).toBe("Schaltet aus …");
    expect(off?.getAttribute("aria-disabled")).toBe("true");
    expect(off?.getBoundingClientRect().width).toBe(before);
    off?.click();
    cancel?.click();
    flushSync();
    expect(confirm()?.open).toBe(true);
    release();
    await settle();

    expect(confirm()).toBeNull();
    expect(api.unshared).toEqual(["lake"]);
  });
});
