import { afterEach, describe, expect, it } from "vitest";
import "../../styles/tokens.css";
import "../../styles/base.css";
import type { InstallOffer, StatusBarAction, StatusBarView } from "../../pwa/status-bar-view";
import { createTranslator } from "../i18n/translator";
import { mountWithTranslator } from "../testing/mount-with-translator";
import PwaSheet from "./PwaSheet.svelte";
import StatusBar from "./StatusBar.svelte";
import { buttonNamed } from "../testing/by-role";

let destroy = () => {};
afterEach(() => {
  destroy();
  document.documentElement.removeAttribute("data-theme");
});

const HIDE_HINT = "Hinweis ausblenden";

function mountStatusBar(view: StatusBarView, { language = "de" as "de" | "en" } = {}) {
  const actions: StatusBarAction[] = [];
  let dismissed = 0;
  const mounted = mountWithTranslator(
    StatusBar,
    {
      view,
      onAction: (action: StatusBarAction) => actions.push(action),
      onDismissHint: () => (dismissed += 1),
    },
    { current: createTranslator(language) },
  );
  destroy = mounted.destroy;
  // The screen is the query container; narrower than 720 px is the phone layout.
  mounted.target.style.containerType = "inline-size";
  mounted.target.style.width = "1000px";
  return { target: mounted.target, actions, dismissed: () => dismissed };
}

const NONE: StatusBarAction = { kind: "none" };

describe("StatusBar", () => {
  it.each([
    {
      status: "updateReady",
      wide: "Neue Version bereit · neu laden zum Wechseln, deine Diashows bleiben, wie sie sind",
      narrow: "Neue Version bereit",
    },
    {
      status: "updateHeld",
      wide: "Neue Version bereit · erst Import, Speichern oder Hinzufügen abschließen, dann neu laden",
      narrow: "Neue Version bereit · erst Import, Speichern oder Hinzufügen abschließen",
    },
    {
      status: "offline",
      wide: "Funktioniert offline · gespeichert auf diesem Gerät",
      narrow: "Funktioniert offline · auf diesem Gerät",
    },
    {
      status: "insecure",
      wide: "Nur online · über diese Adresse kein Offline-Modus und keine Installation",
      narrow: "Nur online · ohne Offline-Modus",
    },
    {
      status: "storageRefused",
      wide: "Offline · auf diesem Gerät, aber nicht dauerhaft gespeichert",
      narrow: "Offline · nicht dauerhaft gespeichert",
    },
    {
      status: "installed",
      wide: "Installiert · offline bereit · gespeichert auf diesem Gerät",
      narrow: "Installiert · offline bereit",
    },
    {
      status: "noConnection",
      wide: "Keine Verbindung · Diashows auf diesem Gerät funktionieren weiter",
      narrow: "Keine Verbindung · funktioniert auf diesem Gerät weiter",
    },
  ] as const)("says $status in full, and shorter on a phone", ({ status, wide, narrow }) => {
    const { target } = mountStatusBar({ status, action: NONE });
    expect(target.innerText.trim()).toBe(wide);
    target.style.width = "400px";
    expect(target.innerText.trim()).toBe(narrow);
  });

  it.each(
    (["light", "dark"] as const).flatMap((theme) => [
      {
        theme,
        language: "de" as const,
        status: "offline" as const,
        narrow: "Funktioniert offline · auf diesem Gerät",
      },
      {
        theme,
        language: "en" as const,
        status: "offline" as const,
        narrow: "Works offline · on this device",
      },
      {
        theme,
        language: "de" as const,
        status: "noConnection" as const,
        narrow: "Keine Verbindung · funktioniert auf diesem Gerät weiter",
      },
      {
        theme,
        language: "en" as const,
        status: "noConnection" as const,
        narrow: "No connection · still works on this device",
      },
    ]),
  )(
    "keeps the whole narrow status text readable in a 320 px wide bar ($status, $language, $theme)",
    ({ theme, language, status, narrow }) => {
      document.documentElement.setAttribute("data-theme", theme);
      // The install hint is what leaves the text the least room.
      const action = { kind: "installPrompt", dismissible: true } as const;
      const { target } = mountStatusBar({ status, action }, { language });
      target.style.width = "320px";
      const text = target.querySelector("footer")?.firstElementChild;
      if (!(text instanceof HTMLElement)) {
        throw new Error("no status text");
      }
      expect(text.innerText.replace(/\s+/g, " ").trim()).toBe(narrow);
      expect(text.scrollWidth).toBeLessThanOrEqual(text.clientWidth);
    },
  );

  it("marks no connection with the warning dot", () => {
    const { target } = mountStatusBar({ status: "noConnection", action: NONE });
    const dot = target.querySelector("footer")?.firstElementChild?.firstElementChild;
    if (!(dot instanceof HTMLElement)) {
      throw new Error("no status dot");
    }
    const lemon = document.createElement("span");
    lemon.style.background = "var(--gl-lemon)";
    target.append(lemon);
    expect(getComputedStyle(dot).backgroundColor).toBe(getComputedStyle(lemon).backgroundColor);
  });

  it("breaks a word of the narrow status text rather than clipping it", () => {
    const { target } = mountStatusBar({ status: "offline", action: NONE });
    // Narrower than "Funktioniert" leaves room for.
    target.style.width = "100px";
    const text = target.querySelector("footer")?.firstElementChild;
    if (!(text instanceof HTMLElement)) {
      throw new Error("no status text");
    }
    expect(text.innerText).toContain("Funktioniert");
    expect(text.scrollWidth).toBeLessThanOrEqual(text.clientWidth);
  });

  it("offers no button when there is nothing to do", () => {
    const { target } = mountStatusBar({ status: "offline", action: NONE });
    expect(target.textContent).toContain("Funktioniert offline");
    expect(target.querySelector("button")).toBeNull();
  });

  it.each([
    { action: { kind: "reload" }, label: "Jetzt neu laden" },
    { action: { kind: "why" }, label: "Warum?" },
    { action: { kind: "keepSafe", offer: null }, label: "So bleibt sie sicher" },
    { action: { kind: "installPrompt", dismissible: true }, label: "App installieren" },
    {
      action: { kind: "installGuide", guide: "ios", dismissible: true },
      label: "Als App installieren",
    },
  ] as const)("offers $label", ({ action, label }) => {
    const { target, actions } = mountStatusBar({ status: "offline", action });
    buttonNamed(target, label).click();
    expect(actions).toEqual([action]);
  });

  it("hides a dismissible install hint with its ✕", () => {
    const { target, dismissed } = mountStatusBar({
      status: "offline",
      action: { kind: "installPrompt", dismissible: true },
    });
    buttonNamed(target, HIDE_HINT).click();
    expect(dismissed()).toBe(1);
  });
});

describe("PwaSheet", () => {
  function mountSheet(
    sheet: Parameters<typeof PwaSheet>[1]["sheet"],
    language: "de" | "en" = "de",
  ) {
    let closed = 0;
    const installs: InstallOffer[] = [];
    const mounted = mountWithTranslator(
      PwaSheet,
      {
        sheet,
        onClose: () => (closed += 1),
        onInstall: (offer: InstallOffer) => installs.push(offer),
      },
      { current: createTranslator(language) },
    );
    destroy = mounted.destroy;
    const dialog = mounted.target.querySelector("dialog");
    if (dialog === null) {
      throw new Error("no dialog shown");
    }
    return { dialog, closed: () => closed, installs };
  }

  function steps(dialog: HTMLElement): string[] {
    return [...dialog.querySelectorAll("ol li")].map((step) => step.textContent?.trim() ?? "");
  }

  function keys(dialog: HTMLElement): string[] {
    return [...dialog.querySelectorAll("ol .key")].map((key) => key.textContent?.trim() ?? "");
  }

  it("guides iOS through the share sheet, the browser's buttons as keys", () => {
    const { dialog, closed } = mountSheet({ kind: "guide", guide: "ios" });
    expect(dialog.querySelector("h3")?.textContent).toBe("Glissando als App");
    expect(steps(dialog)).toEqual([
      "Tippe unten auf Teilen",
      "Wähle Zum Home-Bildschirm",
      "Tippe auf Hinzufügen",
    ]);
    expect(keys(dialog)).toEqual(["Teilen", "Zum Home-Bildschirm", "Hinzufügen"]);
    expect(dialog.textContent).toContain("Danach startest du Glissando vom Home-Bildschirm");
    buttonNamed(dialog, "Verstanden").click();
    expect(closed()).toBe(1);
  });

  it("names Safari's menu items on the Mac in English", () => {
    const { dialog } = mountSheet({ kind: "guide", guide: "mac-safari" }, "en");
    expect(steps(dialog)).toEqual(["Open the File menu", "Choose Add to Dock…", "Click Add"]);
  });

  it("guides Firefox on Android through its menu", () => {
    const { dialog } = mountSheet({ kind: "guide", guide: "firefox-android" });
    expect(keys(dialog)).toEqual(["Menü", "Zum Startbildschirm hinzufügen", "Hinzufügen"]);
  });

  it("tells Firefox on the computer that it does not install apps", () => {
    const { dialog } = mountSheet({ kind: "guide", guide: "firefox-desktop" });
    expect(dialog.querySelector("h3")?.textContent).toBe("Firefox installiert keine Apps");
    expect(dialog.textContent).toContain("Chrome, Edge oder Safari");
    expect(dialog.querySelector("ol")).toBeNull();
  });

  it("explains why the app is online only at an insecure address", () => {
    const { dialog } = mountSheet({ kind: "why", address: "http://192.168.1.20:4173" });
    expect(dialog.querySelector("h3")?.textContent).toBe("Warum nur online?");
    expect(dialog.textContent).toContain(
      "Die Adresse http://192.168.1.20:4173 ist unverschlüsselt.",
    );
    expect(dialog.textContent).toContain("Caddy oder Tailscale");
  });

  it("tells how to keep the slideshows safe and offers installing where it is possible", () => {
    const offer: InstallOffer = { kind: "installPrompt" };
    const { dialog, closed, installs } = mountSheet({ kind: "keepSafe", offer });
    expect(dialog.textContent).toContain(
      "Der Browser kann sie löschen, wenn der Speicher knapp wird.",
    );
    expect(dialog.textContent).toContain(".glissando-Datei");
    buttonNamed(dialog, "Als App installieren").click();
    expect(closed()).toBe(1);
    expect(installs).toEqual([offer]);
  });

  it("offers only the file where installing is impossible", () => {
    const { dialog } = mountSheet({ kind: "keepSafe", offer: null });
    expect(dialog.textContent).toContain(".glissando-Datei");
    expect(dialog.textContent).not.toContain("installierte App");
    expect([...dialog.querySelectorAll("button")].map((b) => b.textContent?.trim())).toEqual([
      "Verstanden",
    ]);
  });
});
