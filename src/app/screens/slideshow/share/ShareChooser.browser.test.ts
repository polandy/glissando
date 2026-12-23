import "../../../../styles/tokens.css";
import "../../../../styles/base.css";
import { flushSync, tick } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import type { ShareLink } from "../../../../server-library/server-library-client";
import { fakeHtmlExportSession } from "../../../html-export/testing/fake-html-export-session";
import { fakeShareLinkSession } from "../../../share-link/testing/fake-share-link-session";
import { FakeShareLinkApi } from "../../../share-link/testing/fake-share-link-api";
import { mountWithTranslator } from "../../../testing/mount-with-translator";
import { fakeVideoExportSession } from "../../../video-export/testing/fake-video-export-session";
import { details } from "../../slideshow-screen-harness";
import type { SlideshowStorage } from "../../view-models";
import ShareFlowHost from "./testing/ShareFlowHost.svelte";

const LINK: ShareLink = {
  token: "q7Rk2vN8xT4mWp1Lc9Hb3A",
  createdAt: "2026-10-11T09:30:00.000Z",
  expiresAt: null,
};
const SERVER: SlideshowStorage = { kind: "server", saving: false, missingCount: 0 };
const DEVICE: SlideshowStorage = { kind: "device", fromImmich: 0, fromDevice: 3 };
const THIRTY_MB = 30_000_000;

let destroy = () => {};
afterEach(() => destroy());
afterEach(() => document.documentElement.removeAttribute("data-theme"));

type ExportState =
  | { kind: "idle"; sizeBytes: number | null }
  | { kind: "this"; fraction: number }
  | { kind: "other" };

async function mountShare({
  storage = SERVER as SlideshowStorage | null,
  shared = null as ShareLink | null,
  exportState = { kind: "idle", sizeBytes: THIRTY_MB } as ExportState,
  audioCodec = "aac" as "aac" | "opus" | null,
} = {}) {
  const api = new FakeShareLinkApi("show", shared);
  const session = fakeShareLinkSession(api);
  const calls = { opened: 0, closed: 0, saved: 0 };
  const mounted = mountWithTranslator(ShareFlowHost, {
    slideshow: details(["a", "b", "c"], { title: "Sommer am See", songCount: 1 }),
    storage,
    linkSession: storage?.kind === "server" ? session : null,
    exportState,
    onExport: () => {
      calls.saved += 1;
      return Promise.resolve("saved" as const);
    },
    onOpened: () => (calls.opened += 1),
    newVideoExport: () => fakeVideoExportSession(audioCodec),
    newHtmlExport: fakeHtmlExportSession,
    onClose: () => (calls.closed += 1),
  });
  destroy = mounted.destroy;
  const { target } = mounted;
  const dialog = () => target.querySelector("dialog");
  const heading = () => dialog()?.querySelector("h2")?.textContent;
  const labelled = (label: string) =>
    [...(dialog()?.querySelectorAll<HTMLElement>("button") ?? [])].find(
      (button) => button.getAttribute("aria-label") === label,
    );
  const option = (title: string): HTMLElement => {
    const found = [...(dialog()?.querySelectorAll<HTMLElement>(".option") ?? [])].find(
      (candidate) => candidate.querySelector("strong")?.textContent === title,
    );
    if (found === undefined) throw new Error(`no row "${title}" in ${dialog()?.innerText}`);
    return found;
  };
  const eyebrows = () =>
    [...(dialog()?.querySelectorAll(".eyebrow") ?? [])].map((node) => node.textContent);
  const groups = () =>
    [...(dialog()?.querySelectorAll(".group") ?? [])].map((group) =>
      [...group.querySelectorAll(".option strong")].map((title) => title.textContent),
    );
  const press = async (element: HTMLElement | undefined) => {
    element?.click();
    await tick();
    await vi.dynamicImportSettled();
    await tick();
    flushSync();
  };
  const shareButton = () => target.querySelector<HTMLButtonElement>(".share-button");
  await press(shareButton() ?? undefined);
  return { target, calls, dialog, heading, labelled, option, eyebrows, groups, press, shareButton };
}

describe("The Share chooser", () => {
  it("names the slideshow and says what each row does", async () => {
    const { dialog, heading, option, calls } = await mountShare();

    expect(heading()).toBe("Teilen");
    expect(dialog()?.textContent).toContain("Sommer am See · 3 Bilder · 1:00 · mit Musik");
    expect(option("Link schicken").textContent).toContain(
      "Antippen und im Browser ansehen. Nichts zu installieren.",
    );
    expect(option("Video schicken").textContent).toContain(
      "Eine Datei für einen Messenger · dauert etwa so lange wie die Diashow",
    );
    expect(option("Ganze Diashow speichern").textContent).toContain(
      "Eine .glissando-Datei, Bilder aus Immich heruntergeladen",
    );
    expect(option("Als Webseite speichern").textContent).toContain(
      "Eine Datei, die im Browser ohne Glissando läuft",
    );
    expect(calls.opened).toBe(1);
  });

  it("groups the rows under Jemandem schicken and Behalten oder umziehen", async () => {
    const { eyebrows, groups } = await mountShare();

    expect(eyebrows()).toEqual(["Jemandem schicken", "Behalten oder umziehen"]);
    expect(groups()).toEqual([
      ["Link schicken", "Video schicken"],
      ["Ganze Diashow speichern", "Als Webseite speichern"],
    ]);
  });

  it.each([
    { storage: SERVER as SlideshowStorage | null, row: "Link schicken", other: "Video schicken" },
    { storage: DEVICE as SlideshowStorage | null, row: "Video schicken", other: "Link schicken" },
    { storage: null, row: "Video schicken", other: "Ganze Diashow speichern" },
  ])(
    "marks the link row Empfohlen, and the video row when there is no link row ($row)",
    async ({ storage, row, other }) => {
      const { option } = await mountShare({ storage });

      expect(option(row).textContent).toContain("Empfohlen");
      expect(option(other).textContent).not.toContain("Empfohlen");
    },
  );

  it.each([
    { audioCodec: "opus" as const, warned: true },
    { audioCodec: "aac" as const, warned: false },
    { audioCodec: null, warned: false },
  ])("warns on the video row: $warned (sound $audioCodec)", async ({ audioCodec, warned }) => {
    const { option } = await mountShare({ audioCodec });
    await tick();
    await new Promise<void>((resolve) => setTimeout(resolve));
    flushSync();

    expect(option("Video schicken").textContent?.includes("iPhone, iPad oder Apple TV")).toBe(
      warned,
    );
  });

  it("shows Link ist an with the An badge once a link exists", async () => {
    const { option } = await mountShare({ shared: LINK });
    await tick();
    await new Promise<void>((resolve) => queueMicrotask(resolve));
    flushSync();

    const row = option("Link ist an");
    expect(row.querySelector(".pill")?.textContent).toBe("An");
    expect(row.querySelector("small")?.textContent).toBe(
      "Alle mit dem Link können zuschauen. Kopiere ihn oder schalte ihn aus.",
    );
    expect(row.textContent).not.toContain("photos.example.org");
    expect(row.textContent).not.toContain("Empfohlen");
  });

  it("says an expired link has expired, with no An badge", async () => {
    const { option, groups } = await mountShare({
      shared: { ...LINK, expiresAt: "1969-12-31T00:00:00.000Z" },
    });
    await tick();
    await new Promise<void>((resolve) => queueMicrotask(resolve));
    flushSync();

    const row = option("Link ist abgelaufen");
    expect(row.querySelector("small")?.textContent).toBe(
      "Schalte ihn aus, um einen neuen zu erstellen.",
    );
    expect(row.querySelector(".pill")).toBeNull();
    expect(groups()[0]).toEqual(["Link ist abgelaufen", "Video schicken"]);
  });

  it("has no link row without a server, and keeps the hint on a device beside one", async () => {
    const none = await mountShare({ storage: null });
    expect(none.groups()[0]).toEqual(["Video schicken"]);
    destroy();

    const { option, groups } = await mountShare({ storage: DEVICE });
    const row = option("Link schicken");
    expect(row.tagName).toBe("DIV");
    expect(row.textContent).toContain(
      "Speichere sie auf deinem Glissando-Server, um einen Link zu schicken.",
    );
    expect(groups()[0]).toEqual(["Video schicken", "Link schicken"]);
  });

  it.each([
    {
      state: { kind: "this", fraction: 0.34 } as ExportState,
      text: "Wird gespeichert\u00a0… 34\u00a0%",
    },
    {
      state: { kind: "other" } as ExportState,
      text: "Erst wenn das laufende Speichern fertig ist",
    },
  ])("tells the file row's state: $text", async ({ state, text }) => {
    const { option } = await mountShare({ exportState: state });

    expect(option("Ganze Diashow speichern").querySelector("small")?.textContent).toBe(text);
  });

  it("gives the size of the file of a device slideshow, or says nothing of it when unknown", async () => {
    const sized = await mountShare({ storage: DEVICE });
    expect(sized.option("Ganze Diashow speichern").querySelector("small")?.textContent).toMatch(
      /30/,
    );
    destroy();
    const unknown = await mountShare({
      storage: DEVICE,
      exportState: { kind: "idle", sizeBytes: null },
    });
    expect(
      unknown.option("Ganze Diashow speichern").querySelector("small")?.textContent,
    ).not.toMatch(/\d/);
  });

  it.each([
    { row: "Link schicken", sheet: "Link schicken" },
    { row: "Video schicken", sheet: "Video schicken" },
    { row: "Als Webseite speichern", sheet: "Als Webseite speichern" },
    { row: "Ganze Diashow speichern", sheet: "Ganze Diashow speichern" },
  ])("opens $row's own sheet, and Zurück returns to the chooser", async ({ row, sheet }) => {
    const { heading, option, labelled, press, eyebrows } = await mountShare();

    await press(option(row));
    expect(heading()).toBe(sheet);
    await press(labelled("Zurück"));

    expect(heading()).toBe("Teilen");
    expect(eyebrows()).toHaveLength(2);
  });

  it("closes everything with Schließen and gives the focus back to the Share button", async () => {
    const { dialog, option, labelled, press, calls, shareButton } = await mountShare();
    await press(option("Video schicken"));

    await press(labelled("Schließen"));

    expect(dialog()).toBeNull();
    expect(calls.closed).toBe(1);
    expect(document.activeElement).toBe(shareButton());
  });

  it("goes back to the chooser with Esc in a nested sheet, and closes with the next Esc", async () => {
    const { dialog, option, heading, press, calls } = await mountShare();
    await press(option("Video schicken"));
    expect(heading()).not.toBe("Teilen");

    dialog()?.dispatchEvent(new Event("cancel", { cancelable: true }));
    await tick();
    flushSync();

    expect(heading()).toBe("Teilen");
    expect(option("Video schicken")).toBeDefined();
    expect(calls.closed).toBe(0);

    dialog()?.dispatchEvent(new Event("cancel", { cancelable: true }));
    await tick();
    flushSync();

    expect(dialog()).toBeNull();
    expect(calls.closed).toBe(1);
  });

  it("goes back to the chooser with Esc in the file sheet", async () => {
    const { dialog, option, heading, press } = await mountShare();
    await press(option("Ganze Diashow speichern"));
    expect(heading()).toBe("Ganze Diashow speichern");

    dialog()?.dispatchEvent(new Event("cancel", { cancelable: true }));
    await tick();
    flushSync();

    expect(heading()).toBe("Teilen");
  });

  it("closes everything with a tap on the scrim in a nested sheet", async () => {
    const { dialog, option, press, calls } = await mountShare();
    await press(option("Ganze Diashow speichern"));

    dialog()?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await tick();
    flushSync();

    expect(dialog()).toBeNull();
    expect(calls.closed).toBe(1);
  });

  const sheets = [
    { name: "a link that is on", storage: SERVER, shared: LINK },
    { name: "the Empfohlen link row", storage: SERVER, shared: null },
    { name: "the device hint", storage: DEVICE, shared: null },
  ];
  const views = sheets.flatMap((sheet) =>
    ["light", "dark"].flatMap((theme) => [320, 412].map((width) => ({ ...sheet, theme, width }))),
  );
  it.each(views)(
    "wraps a row's description instead of cutting it with $name at $width px in $theme",
    async (at) => {
      await page.viewport(at.width, 915);
      document.documentElement.setAttribute("data-theme", at.theme);
      const { option, dialog } = await mountShare({ storage: at.storage, shared: at.shared });
      for (const text of dialog()?.querySelectorAll(".option small") ?? []) {
        expect(text.scrollWidth).toBeLessThanOrEqual(text.clientWidth);
      }
      const lines = document.createRange();
      lines.selectNodeContents(option("Ganze Diashow speichern").querySelector("small") as Node);
      if (at.width === 320) expect(lines.getClientRects().length).toBeGreaterThan(1);
      const root = document.documentElement;
      expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
    },
  );
});
