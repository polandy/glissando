import { flushSync } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { LAKE } from "../link-list/testing/fake-link-list-api";
import { mountLinks, unmountLinks } from "../link-list/testing/links-step-harness";

afterEach(() => unmountLinks());

describe("the settings' Links group (share_link/LINK_LIST.md)", () => {
  it("stands between the picture frame and the backup, only with the server library", () => {
    const { texts, entry } = mountLinks([LAKE]);
    const groups = texts(".eyebrow");
    expect(groups.indexOf("Links")).toBeGreaterThan(groups.indexOf("Bilderrahmen"));
    expect(groups.indexOf("Links")).toBeLessThan(groups.indexOf("Sicherung"));
    expect(entry()?.innerText).toContain("Wiederfinden und ausschalten");
    unmountLinks();

    const without = mountLinks([LAKE], { shown: false });
    expect(without.texts(".eyebrow")).toContain("Sicherung");
    expect(without.entry()).toBeUndefined();
  });

  it("reads nothing before the list is opened", async () => {
    const { api, entry, open } = mountLinks([LAKE]);
    expect(entry()).toBeDefined();
    expect(api.readings).toBe(0);

    await open();

    expect(api.readings).toBe(1);
  });

  it("takes the app's toast into the sheet, but not the focus as it opens", () => {
    const { toast } = mountLinks([LAKE], { toastBefore: "Diashow fertig" });

    expect(toast()?.textContent).toContain("Diashow fertig");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Schließen");
  });

  it("is dimmed without the server, says why, keeps its size and comes back by itself", () => {
    const { entry, reachability, openStep, texts } = mountLinks([LAKE], { reachable: false });
    const height = () => entry()?.getBoundingClientRect().height;
    const dimmed = height();
    expect(entry()?.getAttribute("aria-disabled")).toBe("true");
    expect(entry()?.innerText).toContain("Braucht eine Verbindung zu deinem Glissando-Server.");
    expect(entry()?.innerText).not.toContain("Wiederfinden");
    openStep();
    expect(texts("h2")).toEqual(["Einstellungen"]);

    reachability.set(true);
    flushSync();

    expect(entry()?.getAttribute("aria-disabled")).toBe("false");
    expect(entry()?.innerText).toContain("Wiederfinden und ausschalten");
    expect(height()).toBe(dimmed);
  });

  it("opens the list with the focus on Back, which returns to the row", async () => {
    const { open, texts, press, entry } = mountLinks([LAKE]);
    await open();
    expect(texts("h2")).toEqual(["Links"]);
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Zurück");

    await press("Zurück");

    expect(texts("h2")).toEqual(["Einstellungen"]);
    expect(document.activeElement).toBe(entry());
  });

  it("takes Esc and the back gesture as Back, Close as closing the settings", async () => {
    const { open, sheet, texts, press, closes } = mountLinks([LAKE]);
    await open();

    sheet().dispatchEvent(new Event("cancel", { cancelable: true }));
    flushSync();
    expect(texts("h2")).toEqual(["Einstellungen"]);
    expect(closes()).toBe(0);

    await open();
    await press("Schließen");
    expect(closes()).toBe(1);
  });
});
