/** Shared fixtures for the share page's browser tests: a generated slideshow, and an open frame. */
import { onTestFailed } from "vitest";
import { commands } from "vitest/browser";
import { drawnJpeg, keptInView, loaded, watchPage } from "../../export-player/testing/page-frame";
import { encodeBase64 } from "../../html-export/base64";
import type { PageState } from "../../html-export/page-contract";
import { silentWav } from "../../import/testing/silent-wav";
import sharePage from "virtual:glissando-share-page";
import type { FakeMedium, FakeShareApi } from "./fake-share-api";

/** The shortest a picture may show (`checkOwnDurationMs`). */
const SLIDE_MS = 2000;
const MUSIC_MS = 1500;
/** Real timers: a full playthrough takes seconds and a loaded CI runner can pass the default. */
export const TIMEOUT_MS = 30_000;
const PICTURE_SIZES = [
  [1600, 900],
  [800, 600],
  [900, 1600],
] as const;

async function medium(blob: Blob): Promise<FakeMedium> {
  return { base64: encodeBase64(new Uint8Array(await blob.arrayBuffer())), type: blob.type };
}

/** Generated, with one song, as the share API answers: three pictures at revision 1 by default. */
export async function sharedSlideshow(
  token: string,
  {
    revision = 1,
    pictureCount = PICTURE_SIZES.length,
    withMusic = true,
  }: { revision?: number; pictureCount?: number; withMusic?: boolean } = {},
): Promise<FakeShareApi> {
  const sizes = PICTURE_SIZES.slice(0, pictureCount);
  return {
    token,
    sharePage,
    mode: "shared",
    answer: {
      revision,
      slideshow: {
        title: "Generated <test>",
        createdAt: "2026-07-02T10:00:00Z",
        secondsPerPicture: 3,
        transition: "cut",
        pictures: sizes.map(([width, height]) => ({
          capturedAt: "2026-07-01T00:00:00Z",
          width,
          height,
          durationMs: SLIDE_MS,
          colours: { veil: "#404040", accent: "#C0C0C0" },
        })),
        songs: withMusic ? [{ durationMs: MUSIC_MS, mimeType: "audio/wav" }] : [],
      },
      beats: withMusic ? [null] : [],
      loudness: withMusic ? [null] : [],
    },
    pictures: await Promise.all(
      sizes.map(async ([width, height], index) =>
        medium(await drawnJpeg(width, height, index * 90)),
      ),
    ),
    songs: withMusic ? [await medium(new Blob([silentWav(MUSIC_MS)], { type: "audio/wav" }))] : [],
  };
}

/** `fake`, its page opened by a browser set to German. */
export function inGerman(fake: FakeShareApi): FakeShareApi {
  const speakGerman =
    "<script>Object.defineProperty(navigator, 'language', { value: 'de-DE' });</script>";
  return { ...fake, sharePage: fake.sharePage.replace("<head>", () => `<head>${speakGerman}`) };
}

/** Resolves once `element` is no longer hidden. */
export function shown(element: HTMLElement): Promise<void> {
  return new Promise((resolve) => {
    const observer = new MutationObserver(() => {
      if (element.hidden) return;
      observer.disconnect();
      resolve();
    });
    observer.observe(element, { attributes: true, attributeFilter: ["hidden"] });
  });
}

/** The text of the notice card the page shows; null when it shows none. */
export function shownNotice(shareDocument: Document): string | null {
  const notices = [...shareDocument.querySelectorAll<HTMLElement>(".notice")];
  return notices.find((notice) => !notice.hidden)?.textContent ?? null;
}

/** Kept in view so its clock runs; `cleanups` runs last in first out, so a watch reports first. */
export async function openedShare(
  fake: FakeShareApi,
  cleanups: (() => Promise<void> | void)[],
): Promise<{ frame: HTMLIFrameElement; shareDocument: Document; seen: PageState[] }> {
  const seen: PageState[] = [];
  await commands.serveFakeShareApi(fake);
  cleanups.push(() => commands.stopFakeShareApi(fake.token));
  const frame = document.createElement("iframe");
  // Fits the test viewport wholly, as `keptInView` needs; tall enough for the notice cards.
  Object.assign(frame.style, { width: "400px", height: "320px", border: "0" });
  cleanups.push(() => frame.remove());
  const first = loaded(frame);
  frame.src = `/s/${fake.token}`;
  document.body.append(frame);
  cleanups.push(keptInView(frame));
  const shareDocument = await first;
  const watch = watchPage(frame);
  cleanups.push(() => watch.stop());
  // A timeout alone says nothing; the report names where the page stopped.
  onTestFailed(() => {
    console.error(`the share page stopped: ${JSON.stringify({ seen, ...watch.report() })}`);
  });
  return { frame, shareDocument, seen };
}
