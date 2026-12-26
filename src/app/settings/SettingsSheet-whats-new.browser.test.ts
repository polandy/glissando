import "../../styles/tokens.css";
import "../../styles/base.css";
import { flushSync } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { buttonNamed, findButtonNamed } from "../testing/by-role";
import { newsOnDevice } from "../whatsnew/testing/start-with-news";
import type { NewsSection } from "../whatsnew/testing/news-file";
import { mountSheet, STATE, unmountSheet } from "./testing/settings-sheet-harness";

// Spec: docs/dev/app/WHATSNEW_SCREEN.md
const NEWS: readonly NewsSection[] = [
  ["0.0.3", ["Pending"]],
  ["0.0.2", ["Alpha", "Beta", "Gamma", "Delta"]],
  ["0.0.1", ["Epsilon"]],
];

afterEach(() => unmountSheet());

const text = (element: Element | null | undefined) =>
  (element?.textContent ?? "").replace(/\s+/g, " ").trim();
const titleOf = (dialog: HTMLElement) =>
  text(document.getElementById(dialog.getAttribute("aria-labelledby") ?? ""));

describe("What's new in the settings", () => {
  it("lists every version up to the running one behind the version, all their points", () => {
    const device = newsOnDevice("0.0.2", "0.0.2", NEWS);
    const { dialog } = mountSheet(STATE, { whatsNew: device.whatsNew });

    buttonNamed(dialog, "Das ist neu").click();
    flushSync();

    expect(titleOf(dialog)).toBe("Das ist neu");
    expect([...dialog.querySelectorAll("h3")].map(text)).toEqual([
      "Glissando 0.0.2",
      "Glissando 0.0.1",
    ]);
    expect([...dialog.querySelectorAll("li b")].map(text)).toEqual([
      "Alpha",
      "Beta",
      "Gamma",
      "Delta",
      "Epsilon",
    ]);
    expect([...dialog.querySelectorAll(".badge")].map(text)).toEqual(["Diese Version"]);
    expect(document.activeElement).toBe(buttonNamed(dialog, "Zurück"));
  });

  it("goes back to the settings with the focus on the row", async () => {
    const device = newsOnDevice("0.0.2", "0.0.2", NEWS);
    const { dialog, closes } = mountSheet(STATE, { whatsNew: device.whatsNew });
    buttonNamed(dialog, "Das ist neu").click();
    flushSync();

    buttonNamed(dialog, "Zurück").click();

    await expect.poll(() => titleOf(dialog)).toBe("Einstellungen");
    await expect.poll(() => document.activeElement).toBe(buttonNamed(dialog, "Das ist neu"));
    expect(closes()).toBe(0);
  });

  it("closes the sheet from the list", () => {
    const device = newsOnDevice("0.0.2", "0.0.2", NEWS);
    const { dialog, closes } = mountSheet(STATE, { whatsNew: device.whatsNew });
    buttonNamed(dialog, "Das ist neu").click();
    flushSync();

    buttonNamed(dialog, "Schließen").click();

    expect(closes()).toBe(1);
  });

  it("counts as seen once the list is opened, not before", () => {
    const device = newsOnDevice("0.0.2", "0.0.1", NEWS);
    const { dialog } = mountSheet(STATE, { whatsNew: device.whatsNew });
    expect(device.whatsNew.unseen).toBe(true);

    buttonNamed(dialog, "Das ist neu").click();

    expect(device.whatsNew.unseen).toBe(false);
    expect(device.seen()).toBe("0.0.2");
  });

  it("starts the list at its top, however far down the settings were", async () => {
    await page.viewport(390, 500);
    const device = newsOnDevice("0.0.2", "0.0.2", NEWS);
    const { dialog } = mountSheet(STATE, { whatsNew: device.whatsNew });
    dialog.scrollTop = dialog.scrollHeight;
    expect(dialog.scrollTop).toBeGreaterThan(0);

    buttonNamed(dialog, "Das ist neu").click();
    flushSync();

    expect(dialog.scrollTop).toBe(0);
  });

  it("has no row while no version up to the running one has points", () => {
    const device = newsOnDevice("0.0.2", "0.0.2", [["0.0.3", ["Pending"]]]);
    const { dialog } = mountSheet(STATE, { whatsNew: device.whatsNew });

    expect(text(dialog.querySelector('[aria-labelledby="settings-version"]'))).toContain(
      "Glissando 0.0.2",
    );
    expect(findButtonNamed(dialog, "Das ist neu")).toBeUndefined();
  });
});
