import "../../styles/tokens.css";
import "../../styles/base.css";
import { flushSync } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import {
  STATE,
  groupTitles,
  mountSheet,
  radios,
  unmountSheet,
} from "./testing/settings-sheet-harness";
import { buttonNamed } from "../testing/by-role";

afterEach(() => unmountSheet());

function hintGroup(dialog: HTMLElement): HTMLElement {
  const found = [...dialog.querySelectorAll("section")].find(
    (section) => section.querySelector(".eyebrow")?.textContent?.trim() === "Diashows",
  );
  if (found === undefined) throw new Error("no slideshows group");
  return found;
}

const HELD_UPDATE =
  "Neue Version bereit · erst Import, Speichern oder Hinzufügen abschließen, dann neu laden";

describe("SettingsSheet", () => {
  it("offers the theme and the language as radio groups with the current choice checked", () => {
    const { dialog } = mountSheet();

    const themes = radios(dialog, "Erscheinungsbild");
    const languages = radios(dialog, "Sprache");

    expect(dialog.open).toBe(true);
    expect(themes.map((radio) => radio.textContent?.replace(/\s+/g, " ").trim())).toEqual([
      "Wie das Gerät Hell oder dunkel, je nach Systemeinstellung",
      "Hell",
      "Dunkel",
    ]);
    expect(themes.map((radio) => radio.getAttribute("aria-checked"))).toEqual([
      "true",
      "false",
      "false",
    ]);
    expect(languages.map((radio) => radio.getAttribute("tabindex"))).toEqual(["0", "-1", "-1"]);
    const hintId = themes[0]?.getAttribute("aria-describedby") ?? "";
    expect(document.getElementById(hintId)?.textContent).toBe(
      "Hell oder dunkel, je nach Systemeinstellung",
    );
  });

  it("names the language the browser picks under 'Same as browser'", () => {
    const { dialog } = mountSheet({ ...STATE, browserLanguage: "en" });

    expect(radios(dialog, "Sprache")[0]?.textContent).toContain("Zurzeit Englisch");
  });

  it("saves all slideshows with one click on its button", () => {
    const { dialog, saveAlls } = mountSheet();

    buttonNamed(
      dialog,
      "Alle Diashows speichern Ein ZIP mit je einer .glissando-Datei pro Diashow auf diesem Gerät",
    ).click();

    expect(saveAlls()).toBe(1);
  });

  it("chooses an option by click", () => {
    const { dialog, chosen } = mountSheet();

    radios(dialog, "Erscheinungsbild")[2]?.click();

    expect(chosen.themes).toEqual(["dark"]);
  });

  it("moves the choice and the focus with the arrow keys", () => {
    const { dialog, chosen } = mountSheet({ ...STATE, language: "de" });
    const languages = radios(dialog, "Sprache");

    languages[1]?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    flushSync();

    expect(chosen.languages).toEqual(["en"]);
    expect(document.activeElement).toBe(languages[2]);
  });

  it("closes with the close button and with Escape", () => {
    const { dialog, closes } = mountSheet();

    dialog.querySelector<HTMLButtonElement>('button[aria-label="Schließen"]')?.click();
    dialog.dispatchEvent(new Event("cancel", { cancelable: true }));

    expect(closes()).toBe(2);
    expect(dialog.open).toBe(true);
  });

  it("closes on a tap on the scrim around the sheet", () => {
    const { dialog, closes } = mountSheet();

    radios(dialog, "Sprache")[0]?.click();
    dialog.dispatchEvent(new MouseEvent("click", { bubbles: true }));

    expect(closes()).toBe(1);
  });

  it("names the running build: version, commit and the commit's date", () => {
    const { dialog } = mountSheet();
    const version = dialog.querySelector('[aria-labelledby="settings-version"]');
    expect(version?.textContent?.replace(/\s+/g, " ").trim()).toBe(
      "Version Glissando 0.0.2 87dd486 · 12.10.2026",
    );
  });

  it("offers no update at the version while none waits", () => {
    const { dialog } = mountSheet();
    expect(dialog.textContent).toContain("Glissando 0.0.2");
    expect([...dialog.querySelectorAll("button")].map((b) => b.textContent?.trim())).not.toContain(
      "Neu laden zum Aktualisieren",
    );
  });

  it("offers the update at the version while a new version waits", () => {
    const { dialog, updates } = mountSheet(STATE, { updateWaiting: true });
    buttonNamed(dialog, "Neu laden zum Aktualisieren").click();
    expect(updates()).toBe(1);
  });

  it("says what to finish first instead of the update while work would be lost", () => {
    const { dialog } = mountSheet(STATE, { updateWaiting: true, workUnfinished: true });
    const version = dialog.querySelector<HTMLElement>('[aria-labelledby="settings-version"]');
    expect(version?.innerText).toContain(HELD_UPDATE);
    expect(version?.querySelector("button")).toBeNull();
  });

  it("says nothing about unfinished work while no new version waits", () => {
    const { dialog } = mountSheet(STATE, { workUnfinished: true });
    expect(dialog.textContent).toContain("Glissando 0.0.2");
    expect(dialog.textContent).not.toContain(HELD_UPDATE);
  });

  it("ends with links to the documentation, the source code on GitHub, the licences and self-hosting, each in a new tab", () => {
    const { dialog } = mountSheet();
    const links = [...dialog.querySelectorAll("a")]
      .slice(-4)
      .map(
        (link) =>
          `${link.textContent?.trim()} → ${link.getAttribute("href")} (${link.target}, ${link.rel})`,
      );
    expect(links).toEqual([
      "Dokumentation → https://github.com/polandy/glissando#readme (_blank, noopener noreferrer)",
      "Quellcode auf GitHub → https://github.com/polandy/glissando (_blank, noopener noreferrer)",
      "Open-Source-Lizenzen → third-party-licenses.md (_blank, noopener)",
      "Selbst hosten und Immich → https://github.com/polandy/glissando/blob/main/docs/user/self-hosting.md (_blank, noopener noreferrer)",
    ]);
  });

  const HINT =
    "Bilddauer, Musik und Stimmung stellst du in jeder Diashow einzeln ein. Öffne sie dazu aus der Bibliothek.";

  it("says that picture length, music and mood are set in each slideshow", () => {
    const { dialog } = mountSheet();

    const titles = groupTitles(dialog);
    expect(titles.indexOf("Diashows")).toBe(titles.indexOf("Sprache") + 1);
    expect(hintGroup(dialog).textContent).toContain(HINT);
  });

  it("the hint is text, not a control", () => {
    const { dialog } = mountSheet();

    const group = hintGroup(dialog);
    expect(group.textContent).toContain(HINT);
    expect(group.querySelectorAll("a, button, input, [tabindex], [role=button]")).toHaveLength(0);
  });

  it.each([320, 412])("does not scroll sideways at %i px, light and dark", async (width) => {
    await page.viewport(width, 800);
    const { dialog } = mountSheet();

    for (const theme of ["light", "dark"]) {
      document.documentElement.setAttribute("data-theme", theme);
      expect(hintGroup(dialog).textContent).toContain(HINT);
      const root = document.documentElement;
      expect(root.scrollWidth, theme).toBeLessThanOrEqual(root.clientWidth);
      expect(dialog.scrollWidth, theme).toBeLessThanOrEqual(dialog.clientWidth);
    }
    document.documentElement.removeAttribute("data-theme");
    await page.viewport(414, 896);
  });
});
