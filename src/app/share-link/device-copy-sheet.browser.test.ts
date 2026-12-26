import "../../styles/tokens.css";
import "../../styles/base.css";
import { flushSync, tick } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import {
  DEVICE,
  LINK,
  destroyShare,
  mountShare,
} from "../screens/slideshow/share/testing/mount-share";
import { buttonNamed, findButtonNamed } from "../testing/by-role";
import type { DeviceCopySession, DeviceCopyState } from "./device-copy-session";
import type { ShareLinkSession } from "./share-link-session";

let reported: unknown[] = [];
afterEach(() => {
  destroyShare();
  document.documentElement.removeAttribute("data-theme");
  expect(reported.splice(0)).toEqual([]);
});

const reached = (session: DeviceCopySession, kind: DeviceCopyState["kind"]) =>
  new Promise<void>((resolve) => {
    if (session.state.kind === kind) resolve();
    const stop = session.subscribe((state) => {
      if (state.kind !== kind) return;
      stop();
      resolve();
    });
  });

const linkShown = (link: ShareLinkSession) =>
  new Promise<void>((resolve) => {
    if (link.state.link) resolve();
    const stop = link.subscribe((state) => {
      if (!state.link) return;
      stop();
      resolve();
    });
  });

/** The device slideshow's link sheet, opened from the chooser, before a copy. */
async function openSheet(options: { deviceClips?: number } = {}) {
  const mounted = await mountShare({ storage: DEVICE, ...options });
  const { copy, dialog } = mounted;
  reported = copy.errors;
  await mounted.press(mounted.option("Link schicken"));
  await reached(copy.session, "before");
  flushSync();
  const text = () => (dialog()?.textContent ?? "").replace(/\s+/g, " ");
  const root = () => dialog() ?? document.body;
  const click = async (name: string) => {
    buttonNamed(root(), name).click();
    await tick();
  };
  const hasButton = (name: string) => findButtonNamed(root(), name) !== undefined;
  const alert = () => dialog()?.querySelector('[role="alert"]')?.textContent ?? "";
  const progress = () => dialog()?.querySelector('[role="progressbar"]') ?? null;
  return { ...mounted, text, click, hasButton, alert, progress };
}

async function makeLink(sheet: Awaited<ReturnType<typeof openSheet>>): Promise<void> {
  await sheet.click("Link erstellen");
  await linkShown(sheet.copy.link);
  flushSync();
}

describe("The link sheet of a slideshow on this device (share_link/IN_THE_APP.md)", () => {
  it("explains the copy before sending anything, with Link erstellen and Abbrechen", async () => {
    const { text, hasButton, copy } = await openSheet();

    expect(text()).toContain(
      "Alle mit dem Link können „Sommer am See“ im Browser ansehen, mit Musik. Sonst sehen sie nichts von dir.",
    );
    expect(text()).toContain(
      "Diese Diashow liegt auf diesem Gerät. Damit der Link funktioniert, legt Glissando eine Kopie davon auf deinem eigenen Glissando-Server ab (ca. 12 MB). Nichts geht woanders hin.",
    );
    expect(text()).not.toContain("Videoclip");
    expect(hasButton("Link erstellen")).toBe(true);
    expect(hasButton("Abbrechen")).toBe(true);
    expect(copy.server.published).toBe(0);
  });

  it.each([
    { deviceClips: 1, note: "1 Videoclip fehlt im Link." },
    { deviceClips: 2, note: "2 Videoclips fehlen im Link." },
  ])("says that video clips are left out: $note", async ({ deviceClips, note }) => {
    const { text } = await openSheet({ deviceClips });

    expect(text()).toContain(note);
  });

  it("shows the progress while publishing, and Abbrechen stops it", async () => {
    const sheet = await openSheet();
    const release = sheet.copy.hold();
    await sheet.click("Link erstellen");
    await reached(sheet.copy.session, "copying");
    flushSync();

    expect(sheet.progress()?.getAttribute("aria-valuenow")).toBe("33");
    expect(sheet.text()).toContain(
      "Kopie wird auf deinem Glissando-Server abgelegt · 1 von 3 Bildern",
    );
    expect(sheet.text()).toContain(
      "Der Link ist gleich fertig. Deine Bilder auf diesem Gerät bleiben, wie sie sind.",
    );
    expect(sheet.hasButton("Link erstellen")).toBe(false);

    await sheet.click("Abbrechen");
    await reached(sheet.copy.session, "before");
    release();
    flushSync();
    expect(sheet.hasButton("Link erstellen")).toBe(true);
    expect(sheet.progress()).toBeNull();
    expect(sheet.copy.server.published).toBe(0);
  });

  it("offers no Link aktualisieren for a slideshow of video clips only, but Link ausschalten", async () => {
    const mounted = await mountShare({ storage: DEVICE, clipsOnly: true, shared: LINK });
    reported = mounted.copy.errors;
    await linkShown(mounted.copy.link);
    flushSync();
    await mounted.press(mounted.option("Link ist an"));
    await reached(mounted.copy.session, "link");
    flushSync();

    const root = mounted.dialog() ?? document.body;
    expect(findButtonNamed(root, "Link ausschalten")).toBeDefined();
    expect(findButtonNamed(root, "Link aktualisieren")).toBeUndefined();
  });

  it.each(["Zurück", "Schließen"])("stops the upload when %s leaves the sheet", async (name) => {
    const sheet = await openSheet();
    const release = sheet.copy.hold();
    await sheet.click("Link erstellen");
    await reached(sheet.copy.session, "copying");
    const run = sheet.copy.server.running;

    await sheet.click(name);
    release();
    await run?.catch(() => undefined);

    expect(run).not.toBeNull();
    expect(sheet.copy.server.published).toBe(0);
    expect(sheet.copy.copies.get("show")).toBeUndefined();
  });

  it.each([
    {
      failure: "serverUnavailable" as const,
      text: "Dein Glissando-Server antwortet nicht. Der Link wurde nicht aktualisiert, er funktioniert aber weiter wie bisher.",
    },
    {
      failure: "serverStorageFull" as const,
      text: "Dein Glissando-Server hat keinen Platz für die neue Fassung. Der Link wurde nicht aktualisiert, er funktioniert aber weiter wie bisher.",
    },
  ])("says that a failed update left the link working: $failure", async ({ failure, text }) => {
    const sheet = await openSheet();
    await makeLink(sheet);
    sheet.copy.server.failWith = failure;

    await sheet.click("Link aktualisieren");
    await reached(sheet.copy.session, "failed");
    flushSync();

    expect(sheet.alert()).toContain(text);
    expect(sheet.alert()).not.toContain("kein Link erstellt");
  });

  it.each([
    {
      failure: "serverUnavailable" as const,
      text: "Dein Glissando-Server antwortet nicht. Es wurde kein Link erstellt. Vielleicht startet er gerade neu.",
    },
    {
      failure: "serverStorageFull" as const,
      text: "Dein Glissando-Server hat keinen Platz für diese Kopie. Es wurde kein Link erstellt.",
    },
  ])("reports a failed copy: $failure", async ({ failure, text }) => {
    const sheet = await openSheet();
    sheet.copy.server.failWith = failure;
    await sheet.click("Link erstellen");
    await reached(sheet.copy.session, "failed");
    flushSync();

    expect(sheet.alert()).toContain(text);
    expect(sheet.hasButton("Stattdessen ein Video schicken")).toBe(true);

    sheet.copy.server.failWith = null;
    await sheet.click("Erneut versuchen");
    await linkShown(sheet.copy.link);
    flushSync();
    expect(sheet.alert()).toBe("");
    expect(sheet.dialog()?.querySelector("output")?.textContent).toMatch(/\/s\/token-1$/);
  });

  it("shows the link with Zeigt die Diashow, wie sie am … war and Link aktualisieren", async () => {
    const sheet = await openSheet();
    await makeLink(sheet);

    expect(sheet.dialog()?.querySelector("output")?.textContent).toBe(
      "https://photos.example.org/s/token-1",
    );
    expect(sheet.text()).toMatch(/Zeigt die Diashow, wie sie am .*11.* war\./);
    expect(sheet.text()).not.toContain("Deine Änderungen erscheinen auch hinter dem Link.");
    expect(sheet.hasButton("Link ausschalten")).toBe(true);

    const copying = reached(sheet.copy.session, "copying");
    await sheet.click("Link aktualisieren");
    await copying;
    await reached(sheet.copy.session, "link");
    flushSync();
    expect(sheet.copy.server.published).toBe(2);
    expect(sheet.dialog()?.querySelector("output")?.textContent).toBe(
      "https://photos.example.org/s/token-1",
    );
  });

  const states = ["before", "copying", "failed", "link"] as const;
  const views = states.flatMap((state) =>
    ["light", "dark"].flatMap((theme) => [320, 412].map((width) => ({ state, theme, width }))),
  );
  it.each(views)("fits $state at $width px in $theme", async ({ state, theme, width }) => {
    await page.viewport(width, width === 320 ? 640 : 915);
    document.documentElement.setAttribute("data-theme", theme);
    const sheet = await openSheet({ deviceClips: 2 });
    const release = state === "copying" ? sheet.copy.hold() : () => {};
    if (state === "failed") sheet.copy.server.failWith = "serverUnavailable";
    if (state === "link") await makeLink(sheet);
    else if (state !== "before") {
      await sheet.click("Link erstellen");
      await reached(sheet.copy.session, state);
    }
    flushSync();

    expect(sheet.copy.session.state.kind).toBe(state);
    const root = document.documentElement;
    expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
    sheet.copy.session.cancel();
    release();
  });
});
