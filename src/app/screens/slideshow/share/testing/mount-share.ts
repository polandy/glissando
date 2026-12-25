import { flushSync, tick } from "svelte";
import type { ShareLink } from "../../../../../server-library/server-library-client";
import { fakeHtmlExportSession } from "../../../../html-export/testing/fake-html-export-session";
import { fakeShareLinkSession } from "../../../../share-link/testing/fake-share-link-session";
import { FakeShareLinkApi } from "../../../../share-link/testing/fake-share-link-api";
import { mountWithTranslator } from "../../../../testing/mount-with-translator";
import { fakeVideoExportSession } from "../../../../video-export/testing/fake-video-export-session";
import { vi } from "vitest";
import { details } from "../../../slideshow-screen-harness";
import type { SlideshowStorage } from "../../../view-models";
import { FakeReachability } from "../../../../server-library/testing/fake-reachability";
import ShareFlowHost from "./ShareFlowHost.svelte";

export const LINK: ShareLink = {
  token: "q7Rk2vN8xT4mWp1Lc9Hb3A",
  createdAt: "2026-10-11T09:30:00.000Z",
  expiresAt: null,
};
export const SERVER: SlideshowStorage = { kind: "server", saving: false, missingCount: 0 };
export const DEVICE: SlideshowStorage = { kind: "device", fromImmich: 0, fromDevice: 3 };
const THIRTY_MB = 30_000_000;

let destroy = () => {};

/** Unmounts what the last `mountShare` mounted. */
export function destroyShare(): void {
  destroy();
  destroy = () => {};
}

export type ExportState =
  | { kind: "idle"; sizeBytes: number | null }
  | { kind: "this"; fraction: number }
  | { kind: "other" };

export async function mountShare({
  storage = SERVER as SlideshowStorage | null,
  shared = null as ShareLink | null,
  exportState = { kind: "idle", sizeBytes: THIRTY_MB } as ExportState,
  audioCodec = "aac" as "aac" | "opus" | null,
  tv = false,
  runningTvCode = null as string | null,
  reachable = true,
} = {}) {
  const reachability = new FakeReachability(reachable);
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
    ...(tv && { onShowOnTv: () => {} }),
    runningTvCode,
    reachability,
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
  return {
    target,
    reachability,
    calls,
    dialog,
    heading,
    labelled,
    option,
    eyebrows,
    groups,
    press,
    shareButton,
  };
}
