import { flushSync, tick } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import type { ShareLink } from "../../server-library/server-library-client";
import { FakeScheduler } from "../../ui-kit/testing/fake-scheduler";
import { details } from "../screens/slideshow-screen-harness";
import ShareFlowHost from "../screens/slideshow/share/testing/ShareFlowHost.svelte";
import { fakeVideoExportSession } from "../video-export/testing/fake-video-export-session";
import { mountWithTranslator } from "../testing/mount-with-translator";
import { COPIED_FEEDBACK_MS, ShareLinkSession } from "./share-link-session";
import { FakeShareLinkApi } from "./testing/fake-share-link-api";
import { buttonNamed } from "../testing/by-role";

const LINK: ShareLink = {
  token: "q7Rk2vN8xT4mWp1Lc9Hb3A",
  createdAt: "2026-10-11T09:30:00.000Z",
  expiresAt: null,
};
const SLIDESHOW = details(
  Array.from({ length: 50 }, (_, index) => `p${index}`),
  { title: "Sommer 2025", durationSeconds: 250, songCount: 1 },
);

let destroy: (() => void) | null = null;
afterEach(() => {
  destroy?.();
  destroy = null;
});

async function mountControl({
  shared = null as ShareLink | null,
  origin = "https://photos.example.org",
  withShareSheet = true,
  withClipboard = true,
} = {}) {
  const api = new FakeShareLinkApi("show", shared);
  const scheduler = new FakeScheduler();
  const toasts: string[] = [];
  const session = new ShareLinkSession("show", {
    api,
    origin,
    scheduler,
    now: () => 0,
    clipboard: withClipboard ? { writeText: () => Promise.resolve() } : null,
    shareSheet: withShareSheet ? () => Promise.resolve() : null,
    openTab: () => {},
    onTurnedOff: () => toasts.push("Link ausgeschaltet"),
    log: () => {},
    onError: (error) => {
      throw error;
    },
  });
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
  const click = async (text: string) => {
    button(text).click();
    await settle();
  };
  const row = () => dialog()?.querySelector<HTMLElement>(".group .option") ?? null;
  const openSheet = async () => {
    row()?.click();
    await settle();
  };
  return { target, api, session, scheduler, toasts, dialog, button, click, row, openSheet };
}

describe("The link row and sheet (share_link/IN_THE_APP.md)", () => {
  it("offers a server slideshow that is not shared to be shared", async () => {
    const { row } = await mountControl();

    expect(row()?.tagName).toBe("BUTTON");
    expect(row()?.textContent).toContain("Link schicken");
    expect(row()?.textContent).toContain("Antippen und im Browser ansehen.");
  });

  it("says that a shared slideshow's link is on, with the On pill", async () => {
    const { row } = await mountControl({ shared: LINK });

    expect(row()?.textContent).toContain("Link ist an");
    expect(row()?.querySelector("small")?.textContent).toBe(
      "Alle mit dem Link können zuschauen. Kopiere ihn oder schalte ihn aus.",
    );
    expect(row()?.querySelector(".pill")?.textContent).toBe("An");
  });

  it("explains the link before making it, then shows it once made", async () => {
    const { dialog, click, openSheet, api } = await mountControl();

    await openSheet();
    expect(dialog()?.querySelector("h2")?.textContent).toBe("Link schicken");
    expect(dialog()?.textContent).toContain("Sommer 2025 · 50 Bilder · 4:10 · mit Musik");
    expect(dialog()?.textContent).toContain("Sonst nichts");
    await click("Link erstellen");

    expect(dialog()?.querySelector("output")?.textContent).toBe(
      `https://photos.example.org/s/${api.shared?.token ?? ""}`,
    );
    expect(dialog()?.textContent).toContain("Aktiv seit");
  });

  it("returns to the chooser with Zurück, which then shows the link as shared", async () => {
    const { dialog, click, openSheet, row } = await mountControl();
    await openSheet();
    await click("Link erstellen");

    dialog()?.querySelector<HTMLButtonElement>('button[aria-label="Zurück"]')?.click();
    await tick();
    flushSync();

    expect(dialog()?.querySelector("h2")?.textContent).toBe("Teilen");
    expect(row()?.textContent).toContain("Link ist an");
  });

  it("says when the link was made, in the app's date format", async () => {
    const { openSheet, dialog } = await mountControl({ shared: LINK });
    await openSheet();

    expect(dialog()?.querySelector(".since")?.textContent).toContain("Aktiv seit 11.10.2026");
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
    const { openSheet, dialog } = await mountControl({ shared: LINK, withClipboard: false });
    await openSheet();

    const output = dialog()?.querySelector("output");
    expect(output?.textContent).toContain("/s/q7Rk2vN8xT4mWp1Lc9Hb3A");
    expect(output === null || output === undefined ? "" : getComputedStyle(output).userSelect).toBe(
      "all",
    );
    expect(dialog()?.textContent).not.toContain("Kopieren");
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
    { withShareSheet: true, shown: true },
    { withShareSheet: false, shown: false },
  ])(
    "offers Schicken … only where the browser has a share sheet ($withShareSheet)",
    async ({ withShareSheet, shown }) => {
      const { openSheet, dialog } = await mountControl({ shared: LINK, withShareSheet });
      await openSheet();

      expect(dialog()?.textContent).toContain("Als Zuschauer öffnen");
      expect(dialog()?.textContent?.includes("Schicken …")).toBe(shown);
    },
  );

  it("asks before turning off, then returns to the chooser with the toast", async () => {
    const { openSheet, click, dialog, toasts, row, api } = await mountControl({ shared: LINK });
    await openSheet();

    await click("Link ausschalten");
    expect(dialog()?.querySelector("h2")?.textContent).toBe("Link ausschalten?");
    expect(dialog()?.textContent).toContain("„Sommer 2025“");
    await click("Link ausschalten");

    expect(toasts).toEqual(["Link ausgeschaltet"]);
    expect(api.shared).toBeNull();
    expect(row()?.textContent).toContain("Link schicken");
    expect(dialog()?.querySelector("h2")?.textContent).toBe("Teilen");
  });

  it.each([
    { origin: "http://192.168.1.20:8080", noted: true },
    { origin: "https://photos.example.org", noted: false },
  ])("notes a home network address for $origin: $noted", async ({ origin, noted }) => {
    const { openSheet, dialog } = await mountControl({ origin });
    await openSheet();

    expect(dialog()?.textContent).toContain("Link erstellen");
    expect(dialog()?.textContent?.includes("nur in deinem Heimnetz")).toBe(noted);
  });

  it("shows the server's error with Erneut versuchen, which creates the link", async () => {
    const { openSheet, click, dialog, api } = await mountControl();
    await openSheet();
    api.down = true;

    await click("Link erstellen");
    expect(dialog()?.querySelector('[role="alert"]')?.textContent).toContain(
      "Der Link konnte nicht erstellt werden. Dein Glissando-Server antwortet nicht.",
    );
    api.down = false;
    await click("Erneut versuchen");

    expect(dialog()?.querySelector('[role="alert"]')).toBeNull();
    expect(dialog()?.querySelector("output")).not.toBeNull();
  });

  it("says that the link could not be changed, and Erneut versuchen changes it", async () => {
    const { openSheet, click, dialog, api, session } = await mountControl({ shared: LINK });
    await openSheet();
    api.down = true;

    await session.changeExpiry("week");
    flushSync();
    expect(dialog()?.querySelector('[role="alert"]')?.textContent).toContain(
      "Der Link konnte nicht geändert werden. Dein Glissando-Server antwortet nicht.",
    );
    api.down = false;
    await click("Erneut versuchen");

    expect(dialog()?.querySelector(".since")?.textContent).toContain("gilt bis 18.10.2026");
    expect(dialog()?.querySelector('[role="alert"]')).toBeNull();
  });

  it("shows an unexpected failure in the sheet with Erneut versuchen, which creates the link", async () => {
    const { openSheet, click, dialog, api } = await mountControl();
    await openSheet();
    api.failWith = new Error("boom");

    await click("Link erstellen");
    await tick();
    expect(dialog()?.querySelector('[role="alert"]')?.textContent).toContain(
      "Etwas ist schiefgegangen.",
    );
    api.failWith = null;
    await click("Erneut versuchen");

    expect(dialog()?.querySelector('[role="alert"]')).toBeNull();
    expect(dialog()?.querySelector("output")).not.toBeNull();
  });
});
