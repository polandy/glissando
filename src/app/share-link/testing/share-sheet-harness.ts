import { flushSync } from "svelte";
import "../../../styles/tokens.css";
import "../../../styles/base.css";
import type { ShareLink } from "../../../server-library/server-library-client";
import { FakeScheduler } from "../../../ui-kit/testing/fake-scheduler";
import { details } from "../../screens/slideshow-screen-harness";
import ShareFlowHost from "../../screens/slideshow/share/testing/ShareFlowHost.svelte";
import { fakeVideoExportSession } from "../../video-export/testing/fake-video-export-session";
import { mountWithTranslator } from "../../testing/mount-with-translator";
import { ShareLinkSession } from "../share-link-session";
import { FakeShareLinkApi } from "./fake-share-link-api";
import { buttonNamed, findButtonNamed } from "../../testing/by-role";

export const LINK: ShareLink = {
  token: "q7Rk2vN8xT4mWp1Lc9Hb3A",
  createdAt: "2026-10-11T09:30:00.000Z",
  expiresAt: null,
};
const PICTURES = Array.from({ length: 50 }, (_, index) => `p${index}`);
/** The narrow and the wide phone the sheet is measured at. */
export const PHONES = [
  { width: 320, height: 640 },
  { width: 412, height: 915 },
] as const;

let destroy: (() => void) | null = null;
/** What the sheet's session handed on to the app. */
export const errors: unknown[] = [];

/** Unmounts the sheet, as the screen's end does. */
export function unmountShareSheet(): void {
  destroy?.();
  destroy = null;
}

export async function mountControl({
  shared = null as ShareLink | null,
  origin = "https://photos.example.org",
  withShareSheet = true,
  withClipboard = true,
  now = 0,
  songCount = 1,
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
    slideshow: details(PICTURES, { title: "Sommer 2025", durationSeconds: 250, songCount }),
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
