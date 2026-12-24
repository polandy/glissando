import { flushSync, tick } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import "../../styles/tokens.css";
import "../../styles/base.css";
import {
  ServerLibraryUnavailableError,
  type ShareLink,
} from "../../server-library/server-library-client";
import { FakeScheduler } from "../../ui-kit/testing/fake-scheduler";
import { details } from "../screens/slideshow-screen-harness";
import ShareFlowHost from "../screens/slideshow/share/testing/ShareFlowHost.svelte";
import { fakeVideoExportSession } from "../video-export/testing/fake-video-export-session";
import { mountWithTranslator } from "../testing/mount-with-translator";
import { COPIED_FEEDBACK_MS, ShareLinkSession } from "./share-link-session";
import { FakeShareLinkApi } from "./testing/fake-share-link-api";
import { buttonNamed, findButtonNamed } from "../testing/by-role";

const LINK: ShareLink = {
  token: "q7Rk2vN8xT4mWp1Lc9Hb3A",
  createdAt: "2026-10-11T09:30:00.000Z",
  expiresAt: null,
};
const SLIDESHOW = details(
  Array.from({ length: 50 }, (_, index) => `p${index}`),
  { title: "Sommer 2025", durationSeconds: 250, songCount: 1 },
);
/** The narrow and the wide phone the sheet is measured at. */
const PHONES = [
  { width: 320, height: 640 },
  { width: 412, height: 915 },
] as const;

let destroy: (() => void) | null = null;
const errors: unknown[] = [];
afterEach(() => {
  destroy?.();
  destroy = null;
  document.documentElement.removeAttribute("data-theme");
  const reported = errors.splice(0);
  expect(reported).toEqual([]);
});

async function mountControl({
  shared = null as ShareLink | null,
  origin = "https://photos.example.org",
  withShareSheet = true,
  withClipboard = true,
  now = 0,
} = {}) {
  const api = new FakeShareLinkApi("show", shared);
  const scheduler = new FakeScheduler();
  const toasts: string[] = [];
  const session = new ShareLinkSession("show", {
    api,
    origin,
    scheduler,
    now: () => now,
    clipboard: withClipboard ? { writeText: () => Promise.resolve() } : null,
    shareSheet: withShareSheet ? () => Promise.resolve() : null,
    openTab: () => {},
    onTurnedOff: () => toasts.push("Link ausgeschaltet"),
    log: () => {},
    onError: (error) => errors.push(error),
  });
  // The flow does not await opening; the test does, so that making the link has happened.
  let opening = Promise.resolve();
  const open = session.open.bind(session);
  session.open = () => (opening = open());
  const mounted = mountWithTranslator(ShareFlowHost, {
    slideshow: SLIDESHOW,
    storage: { kind: "server", saving: false, missingCount: 0 },
    linkSession: session,
    exportState: { kind: "idle", sizeBytes: null },
    onExport: () => Promise.resolve("saved" as const),
    onOpened: () => {},
    newVideoExport: () => fakeVideoExportSession(),
    newHtmlExport: () => {
      throw new Error("not used");
    },
    onClose: () => {},
  });
  destroy = mounted.destroy;
  const { target } = mounted;
  target.querySelector<HTMLButtonElement>(".share-button")?.click();
  await settle();

  async function settle(): Promise<void> {
    await api.settled();
    flushSync();
  }
  const dialog = () => target.querySelector("dialog");
  const button = (text: string) => buttonNamed(target, text);
  const hasButton = (text: string) => findButtonNamed(target, text) !== undefined;
  const click = async (text: string) => {
    button(text).click();
    await settle();
  };
  const row = () => dialog()?.querySelector<HTMLElement>(".group .option") ?? null;
  const openSheet = async () => {
    row()?.click();
    await opening;
    await settle();
  };
  const text = () => (dialog()?.textContent ?? "").replace(/\s+/g, " ");
  const alert = () => dialog()?.querySelector('[role="alert"]') ?? null;
  const address = () => dialog()?.querySelector("output")?.textContent ?? null;
  const radio = (label: string) => {
    const found = [...target.querySelectorAll<HTMLButtonElement>('[role="radio"]')].find(
      (candidate) => candidate.textContent.trim() === label,
    );
    if (found === undefined) throw new Error(`no radio "${label}"`);
    return found;
  };
  const accents = () =>
    [...(dialog()?.querySelectorAll(".btn.primary") ?? [])].map((found) =>
      found.textContent.trim(),
    );
  return {
    ...{ target, api, session, scheduler, toasts, dialog, button, hasButton, click, row },
    ...{ openSheet, settle, text, alert, address, radio, accents },
  };
}

describe("The link row and sheet (share_link/IN_THE_APP.md)", () => {
  it("offers a server slideshow that is not shared to be shared, making nothing yet", async () => {
    const { row, api } = await mountControl();

    expect(row()?.tagName).toBe("BUTTON");
    expect(row()?.textContent).toContain("Link schicken");
    expect(row()?.textContent).toContain("Antippen und im Browser ansehen.");
    expect(api.expiries).toEqual([]);
  });

  it("says that a shared slideshow's link is on, with the On pill", async () => {
    const { row } = await mountControl({ shared: LINK });

    expect(row()?.textContent).toContain("Link ist an");
    expect(row()?.querySelector("small")?.textContent).toBe(
      "Alle mit dem Link können zuschauen. Kopiere ihn oder schalte ihn aus.",
    );
    expect(row()?.querySelector(".pill")?.textContent).toBe("An");
  });

  it("shows Der Link wird erstellt … and then the link", async () => {
    const { row, api, settle, text, address, dialog } = await mountControl();
    const release = api.hold();

    row()?.click();
    await tick();
    flushSync();
    const status = dialog()?.querySelector('[role="status"]');
    expect(status?.textContent.trim()).toBe("Der Link wird erstellt …");
    release();
    await settle();

    expect(address()).toBe(`https://photos.example.org/s/${api.shared?.token ?? ""}`);
    expect(text()).not.toContain("Der Link wird erstellt …");
    expect(text()).toContain(
      "Alle mit dem Link können „Sommer 2025“ im Browser ansehen, mit Musik. Sonst sehen sie nichts von dir.",
    );
    expect(text()).toContain(
      "Gilt, bis du ihn ausschaltest. Deine Änderungen erscheinen auch hinter dem Link.",
    );
  });

  it("returns to the chooser with Zurück, which then shows the link as shared", async () => {
    const { dialog, openSheet, row } = await mountControl();
    await openSheet();

    dialog()?.querySelector<HTMLButtonElement>('button[aria-label="Zurück"]')?.click();
    await tick();
    flushSync();

    expect(dialog()?.querySelector("h2")?.textContent).toBe("Teilen");
    expect(row()?.textContent).toContain("Link ist an");
  });

  it("offers Erneut versuchen and a video instead when making it fails", async () => {
    const { openSheet, click, api, alert, address, dialog, hasButton } = await mountControl();
    const make = api.share.bind(api);
    api.share = () => Promise.reject(new ServerLibraryUnavailableError("POST share"));

    await openSheet();
    expect(alert()?.textContent).toContain(
      "Der Link konnte nicht erstellt werden. Dein Glissando-Server antwortet nicht.",
    );
    expect(hasButton("Stattdessen ein Video schicken")).toBe(true);
    api.share = make;
    await click("Erneut versuchen");
    expect(alert()).toBeNull();
    expect(address()).not.toBeNull();
    expect(dialog()?.textContent).not.toContain("Stattdessen ein Video schicken");
  });

  it("opens the video sheet with Stattdessen ein Video schicken", async () => {
    const { openSheet, click, api, dialog } = await mountControl();
    api.share = () => Promise.reject(new ServerLibraryUnavailableError("POST share"));
    await openSheet();

    await click("Stattdessen ein Video schicken");

    await expect.poll(() => dialog()?.querySelector("h2")?.textContent).toBe("Video schicken");
  });

  it("ends the spinner with the general error on an unexpected failure", async () => {
    const { openSheet, click, api, alert, address, text } = await mountControl();
    const make = api.share.bind(api);
    api.share = () => Promise.reject(new Error("boom"));

    await openSheet();
    expect(alert()?.textContent).toContain("Etwas ist schiefgegangen.");
    expect(text()).not.toContain("Der Link wird erstellt …");
    expect(errors.splice(0)).toEqual([new Error("boom")]);
    api.share = make;
    await click("Erneut versuchen");

    expect(alert()).toBeNull();
    expect(address()).not.toBeNull();
  });

  it("makes no new link after the link was turned off", async () => {
    const { openSheet, click, dialog, toasts, row, api } = await mountControl({ shared: LINK });
    await openSheet();

    await click("Link ausschalten");
    expect(dialog()?.querySelector("h2")?.textContent).toBe("Link ausschalten?");
    expect(dialog()?.textContent).toContain("„Sommer 2025“");
    await click("Link ausschalten");

    expect(toasts).toEqual(["Link ausgeschaltet"]);
    expect(row()?.textContent).toContain("Link schicken");
    expect(dialog()?.querySelector("h2")?.textContent).toBe("Teilen");
    expect(api.shared).toBeNull();
    expect(api.expiries).toEqual([]);
  });

  it.each([
    { withShareSheet: true, accent: "Schicken …" },
    { withShareSheet: false, accent: "Kopieren" },
  ])(
    "puts Schicken … first where the device can share, and Kopieren where it cannot ($withShareSheet)",
    async ({ withShareSheet, accent }) => {
      const { openSheet, accents, hasButton } = await mountControl({
        shared: LINK,
        withShareSheet,
      });
      await openSheet();

      expect(accents()).toEqual([accent]);
      expect(hasButton("Ansehen wie sie")).toBe(true);
      expect(hasButton("Schicken …")).toBe(withShareSheet);
    },
  );

  it("changes the end date behind Ändern and keeps the address", async () => {
    const { openSheet, button, click, radio, settle, api, address, text, dialog } =
      await mountControl({ shared: LINK });
    await openSheet();
    const before = address();
    expect(dialog()?.querySelector('[role="radiogroup"]')).toBeNull();

    await click("Ändern");
    expect(button("Ändern").getAttribute("aria-expanded")).toBe("true");
    expect(radio("Bis ich ihn ausschalte").getAttribute("aria-checked")).toBe("true");
    radio("7 Tage lang").click();
    await settle();

    expect(api.expiryChanges).toEqual([7 * 86_400]);
    expect(dialog()?.querySelector('[role="radiogroup"]')).toBeNull();
    expect(button("Ändern").getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(button("Ändern"));
    expect(text()).toContain("Gilt bis 18.10.2026.");
    expect(address()).toBe(before);
    await click("Ändern");
    const checked = dialog()?.querySelectorAll('[role="radio"][aria-checked="true"]');
    expect(checked?.length).toBe(0);
    expect(radio("Bis ich ihn ausschalte").tabIndex).toBe(0);
  });

  it("moves between the end dates with the arrow keys without choosing one", async () => {
    const { openSheet, click, radio, api } = await mountControl({ shared: LINK });
    await openSheet();
    await click("Ändern");
    const never = radio("Bis ich ihn ausschalte");
    never.focus();

    never.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    flushSync();

    expect(document.activeElement).toBe(radio("1 Tag lang"));
    expect(api.expiryChanges).toEqual([]);
  });

  it("says that the link could not be changed, and Erneut versuchen changes it", async () => {
    const { openSheet, click, radio, settle, api, alert, text } = await mountControl({
      shared: LINK,
    });
    await openSheet();
    await click("Ändern");
    api.down = true;

    radio("7 Tage lang").click();
    await settle();
    expect(alert()?.textContent).toContain(
      "Der Link konnte nicht geändert werden. Dein Glissando-Server antwortet nicht.",
    );
    api.down = false;
    await click("Erneut versuchen");

    expect(text()).toContain("Gilt bis 18.10.2026.");
    expect(alert()).toBeNull();
  });

  it("says an expired link expired and revives it with a new end date", async () => {
    const { openSheet, click, radio, settle, text } = await mountControl({
      shared: { ...LINK, expiresAt: "2026-10-10T12:00:00.000Z" },
      now: Date.parse("2026-10-11T12:00:00.000Z"),
    });
    await openSheet();
    expect(text()).toContain("Am 10.10.2026 abgelaufen.");

    await click("Ändern");
    radio("7 Tage lang").click();
    await settle();

    expect(text()).toContain("Gilt bis 18.10.2026.");
    expect(text()).not.toContain("abgelaufen");
  });

  it("reads Kopiert for 2 s after copying, then Kopieren again", async () => {
    const { openSheet, click, button, scheduler } = await mountControl({ shared: LINK });
    await openSheet();

    await click("Kopieren");
    expect(button("Kopiert")).toBeTruthy();
    scheduler.advance(COPIED_FEEDBACK_MS);
    flushSync();

    expect(button("Kopieren")).toBeTruthy();
  });

  it("leaves the session to the screen that owns it when the row goes", async () => {
    const { openSheet, click, session, scheduler } = await mountControl({ shared: LINK });
    await openSheet();
    await click("Kopieren");

    destroy?.();
    destroy = null;

    expect(session.state.copied).toBe(true);
    expect(scheduler.pending).toBe(1);
  });

  it("leaves Kopieren out where the browser has no clipboard, the link still selectable", async () => {
    const { openSheet, dialog, hasButton } = await mountControl({
      shared: LINK,
      withClipboard: false,
    });
    await openSheet();

    const output = dialog()?.querySelector("output");
    expect(output?.textContent).toContain("/s/q7Rk2vN8xT4mWp1Lc9Hb3A");
    expect(output === null || output === undefined ? "" : getComputedStyle(output).userSelect).toBe(
      "all",
    );
    expect(hasButton("Kopieren")).toBe(false);
  });

  it("shows the link's QR code on QR-Code and hides it again", async () => {
    const { openSheet, click, button, dialog } = await mountControl({ shared: LINK });
    await openSheet();

    await click("QR-Code");
    expect(button("QR-Code").getAttribute("aria-pressed")).toBe("true");
    expect(dialog()?.querySelector('svg[aria-label="QR-Code des Links"] path')).not.toBeNull();
    await click("QR-Code");

    expect(button("QR-Code").getAttribute("aria-pressed")).toBe("false");
    expect(dialog()?.querySelector('svg[aria-label="QR-Code des Links"]')).toBeNull();
  });

  it.each([
    { origin: "http://192.168.1.20:8080", noted: true },
    { origin: "https://photos.example.org", noted: false },
  ])(
    "warns that the link only works at home on a home address ($origin)",
    async ({ origin, noted }) => {
      const { openSheet, text, address } = await mountControl({ origin });
      await openSheet();

      expect(address()).not.toBeNull();
      expect(text().includes("nur in deinem Heimnetz")).toBe(noted);
    },
  );

  it.each(["light", "dark"])("never scrolls sideways on a phone, %s", async (theme) => {
    document.documentElement.setAttribute("data-theme", theme);
    const { openSheet, click, dialog, accents } = await mountControl({
      shared: { ...LINK, expiresAt: "2026-10-18T12:00:00.000Z" },
      origin: "http://192.168.1.20:8080",
    });
    await openSheet();
    await click("Ändern");
    await click("QR-Code");

    for (const { width, height } of PHONES) {
      await page.viewport(width, height);
      const root = document.documentElement;
      expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
      const past = [...(dialog()?.querySelectorAll("*") ?? [])].filter(
        (element) => element.getBoundingClientRect().right > root.clientWidth + 0.5,
      );
      expect(past).toEqual([]);
      expect(accents()).toEqual(["Schicken …"]);
    }
  });
});
