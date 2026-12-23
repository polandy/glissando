import { afterEach, describe, expect, it, onTestFailed } from "vitest";
import { commands, page } from "vitest/browser";
import {
  drawnJpeg,
  keptInView,
  loaded,
  stateReached,
  watchPage,
} from "../export-player/testing/page-frame";
import { encodeBase64 } from "../html-export/base64";
import type { PageState } from "../html-export/page-contract";
import { silentWav } from "../import/testing/silent-wav";
import type { PlaybackState } from "../tv-remote/tv-protocol";
import sharePage from "virtual:glissando-share-page";
import type { FakeMedium } from "./testing/fake-share-api";
import type { FakeTvApi } from "./testing/fake-tv-api";

/** Long enough that the slideshow still plays when the pause arrives on a loaded runner. */
const SLIDE_MS = 8000;
const MUSIC_MS = 1500;
/** Real timers and a real stream, as in the share page's own test. */
const TIMEOUT_MS = 30_000;
const CODES = ["KQMT", "WXRB"];
const SMALL = { width: 400, height: 320 };
const HD = { width: 1280, height: 720 };
const FULL_HD = { width: 1920, height: 1080 };
const CENTRE_SLACK_PX = 8;
/** `--gl-size-title` times the TV scale of a 1920 px wide screen. */
const FULL_HD_CAPTION_PX = 25.6;

async function medium(blob: Blob): Promise<FakeMedium> {
  return { base64: encodeBase64(new Uint8Array(await blob.arrayBuffer())), type: blob.type };
}

/** A generated slideshow of two pictures and one song, as the phone would choose it. */
async function fakeTvApi(): Promise<FakeTvApi> {
  return {
    sharePage,
    codes: CODES,
    answer: {
      revision: 1,
      slideshow: {
        title: "Generated on TV",
        createdAt: "2026-07-02T10:00:00Z",
        secondsPerPicture: 3,
        transition: "cut",
        pictures: [0, 1].map(() => ({
          capturedAt: "2026-07-01T00:00:00Z",
          width: 1600,
          height: 900,
          durationMs: SLIDE_MS,
          colours: { veil: "#404040", accent: "#C0C0C0" },
        })),
        songs: [{ durationMs: MUSIC_MS, mimeType: "audio/wav" }],
      },
      beats: [null],
      loudness: [null],
    },
    pictures: await Promise.all(
      [0, 1].map(async (index) => medium(await drawnJpeg(1600, 900, index * 120))),
    ),
    songs: [await medium(new Blob([silentWav(MUSIC_MS)], { type: "audio/wav" }))],
  };
}

/** Resolves once the TV card shows and says `text`. */
function cardSays(tvDocument: Document, text: string): Promise<void> {
  const says = () =>
    [...tvDocument.querySelectorAll<HTMLElement>(".tv-card")].some(
      (card) => !card.hidden && (card.textContent ?? "").includes(text),
    );
  return new Promise((resolve) => {
    if (says()) return resolve();
    const observer = new MutationObserver(() => {
      if (!says()) return;
      observer.disconnect();
      resolve();
    });
    observer.observe(tvDocument.body, { subtree: true, childList: true, attributes: true });
  });
}

/** The box around what the card draws: its text, the QR code's frame and the button. */
function contentBox(card: Element): DOMRect {
  const boxes = [...card.querySelectorAll(".qr-frame, button")].map((node) =>
    node.getBoundingClientRect(),
  );
  const walker = card.ownerDocument.createTreeWalker(card, NodeFilter.SHOW_TEXT);
  for (let text = walker.nextNode(); text !== null; text = walker.nextNode()) {
    const range = card.ownerDocument.createRange();
    range.selectNodeContents(text);
    boxes.push(...range.getClientRects());
  }
  const left = Math.min(...boxes.map((box) => box.left));
  const top = Math.min(...boxes.map((box) => box.top));
  return new DOMRect(
    left,
    top,
    Math.max(...boxes.map((box) => box.right)) - left,
    Math.max(...boxes.map((box) => box.bottom)) - top,
  );
}

function expectCentred(card: Element, width: number, height: number): void {
  const box = contentBox(card);
  expect(Math.abs(box.left + box.width / 2 - width / 2)).toBeLessThanOrEqual(CENTRE_SLACK_PX);
  expect(Math.abs(box.top + box.height / 2 - height / 2)).toBeLessThanOrEqual(CENTRE_SLACK_PX);
}

function boxOf(tvDocument: Document, selector: string): DOMRect {
  const found = tvDocument.querySelector(selector);
  if (found === null) throw new Error(`the TV card has no ${selector}`);
  return found.getBoundingClientRect();
}

const apart = (a: DOMRect, b: DOMRect) =>
  a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;

/** The next report that `matches`, the ones before it skipped. */
async function reportWhere(matches: (state: PlaybackState) => boolean): Promise<PlaybackState> {
  for (;;) {
    const state = (await commands.nextFakeTvReport()) as PlaybackState;
    if (matches(state)) return state;
  }
}

describe("the share page as the TV page", () => {
  const cleanups: (() => Promise<void> | void)[] = [];
  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
  });

  async function opened(fake: FakeTvApi, size = SMALL) {
    const seen: PageState[] = [];
    await commands.serveFakeTvApi(fake);
    cleanups.push(() => commands.stopFakeTvApi());
    const frame = document.createElement("iframe");
    Object.assign(frame.style, {
      width: `${String(size.width)}px`,
      height: `${String(size.height)}px`,
      border: "0",
    });
    cleanups.push(() => frame.remove());
    const first = loaded(frame);
    frame.src = "/tv";
    document.body.append(frame);
    cleanups.push(keptInView(frame));
    const tvDocument = await first;
    const watch = watchPage(frame);
    cleanups.push(() => watch.stop());
    onTestFailed(() => {
      console.error(`the TV page stopped: ${JSON.stringify({ seen, ...watch.report() })}`);
    });
    return { frame, tvDocument, seen };
  }

  async function paired(size: { readonly width: number; readonly height: number }) {
    const { tvDocument } = await opened(await fakeTvApi(), size);
    await cardSays(tvDocument, CODES[0] ?? "");
    await tvDocument.fonts.ready;
    const card = tvDocument.querySelector(".tv-card");
    if (card === null) throw new Error("the TV page has no card");
    return { tvDocument, card };
  }

  it("centres the pairing card", { timeout: TIMEOUT_MS }, async () => {
    const { card } = await paired(HD);
    expectCentred(card, HD.width, HD.height);
  });

  it("centres the connected card", { timeout: TIMEOUT_MS }, async () => {
    const { tvDocument, card } = await paired(HD);
    await commands.sendFakeTvEvent("claimed", {});
    await cardSays(tvDocument, "Phone connected");
    expectCentred(card, HD.width, HD.height);
  });

  it.each([
    { size: HD, atLeast: 120 },
    { size: FULL_HD, atLeast: 200 },
  ])(
    "draws the code at least $atLeast px high at $size.width × $size.height",
    { timeout: TIMEOUT_MS },
    async ({ size, atLeast }) => {
      const { tvDocument } = await paired(size);
      expect(boxOf(tvDocument, ".tv-code").height).toBeGreaterThanOrEqual(atLeast);
    },
  );

  it("captions the QR code and the code", { timeout: TIMEOUT_MS }, async () => {
    const { tvDocument } = await paired(HD);
    const captions = [...tvDocument.querySelectorAll(".tv-caption")].map((p) => p.textContent);
    expect(captions).toEqual([
      "Scan with your phone's camera",
      "or open a slideshow on your phone, tap “Show on TV” and type these letters",
    ]);
  });

  it("grows the captions with the screen", { timeout: TIMEOUT_MS }, async () => {
    const { tvDocument } = await paired(FULL_HD);
    const sizes = [...tvDocument.querySelectorAll(".tv-caption")].map((caption) =>
      parseFloat(tvDocument.defaultView?.getComputedStyle(caption).fontSize ?? ""),
    );
    expect(sizes).toHaveLength(2);
    // Engines round a font size to their own subpixel grid.
    for (const size of sizes) expect(size).toBeCloseTo(FULL_HD_CAPTION_PX, 1);
  });

  it("keeps the heading on one line from 960 px width", { timeout: TIMEOUT_MS }, async () => {
    const { tvDocument } = await paired({ width: 960, height: 720 });
    const heading = tvDocument.querySelector("h2");
    if (heading === null) throw new Error("the TV card has no heading");
    const range = tvDocument.createRange();
    range.selectNodeContents(heading);
    expect(range.getClientRects()).toHaveLength(1);
  });

  it("stacks QR code and code on a narrow, tall screen", { timeout: TIMEOUT_MS }, async () => {
    const { tvDocument } = await paired({ width: 600, height: 700 });
    expect(boxOf(tvDocument, ".qr-frame").bottom).toBeLessThanOrEqual(
      boxOf(tvDocument, ".tv-code").top,
    );
  });

  it(
    "keeps QR code, code and the sound button apart at 400 × 320",
    { timeout: TIMEOUT_MS },
    async () => {
      const { tvDocument, card } = await paired(SMALL);
      expect(card.scrollHeight).toBeLessThanOrEqual(card.clientHeight);
      const qr = boxOf(tvDocument, ".qr-frame");
      const code = boxOf(tvDocument, ".tv-code");
      const sound = boxOf(tvDocument, ".allow-sound");
      expect(qr.right).toBeLessThanOrEqual(code.left);
      expect(boxOf(tvDocument, ".tv-card .qr").height).toBeLessThanOrEqual(SMALL.height * 0.4);
      expect([apart(qr, code), apart(qr, sound), apart(code, sound)]).toEqual([true, true, true]);
      for (const box of [qr, code, sound]) {
        expect(box.left).toBeGreaterThanOrEqual(0);
        expect(box.top).toBeGreaterThanOrEqual(0);
        expect(box.right).toBeLessThanOrEqual(SMALL.width);
        expect(box.bottom).toBeLessThanOrEqual(SMALL.height);
      }
    },
  );

  it("embeds the wordmark face", { timeout: TIMEOUT_MS }, async () => {
    const { tvDocument } = await paired(SMALL);
    const family = tvDocument.defaultView
      ?.getComputedStyle(tvDocument.documentElement)
      .getPropertyValue("--gl-font-wordmark")
      .split(",")[0]
      ?.trim();
    expect(family).toBeTruthy();
    const faces = tvDocument.querySelector("style")?.textContent?.match(/@font-face\s*\{[^}]*\}/g);
    expect(faces?.filter((face) => face.includes(`font-family: ${family ?? ""}`))).toHaveLength(1);
  });

  it(
    "pairs by its code, plays what the phone chose, pauses on command and pairs anew at the end",
    { timeout: TIMEOUT_MS },
    async () => {
      const { frame, tvDocument, seen } = await opened(await fakeTvApi());
      const tv = page.frameLocator(page.elementLocator(frame));
      await cardSays(tvDocument, CODES[0] ?? "");
      expect(tvDocument.querySelector(".tv-code")?.textContent).toBe(CODES[0]);
      expect(tvDocument.querySelector(".tv-card .qr")?.getAttribute("aria-label")).toBeTruthy();
      // The gesture a viewer gives with OK on the TV remote, so the music may start by itself.
      await tv.getByRole("button", { name: "Allow sound" }).click();

      const playing = stateReached(tvDocument, "playing", seen);
      await commands.sendFakeTvEvent("claimed", {});
      await cardSays(tvDocument, "Phone connected");
      await commands.sendFakeTvEvent("show", {});
      await playing;
      expect(tvDocument.title).toBe("Generated on TV");
      await reportWhere((state) => state.playing);

      const paused = stateReached(tvDocument, "paused", seen);
      await commands.sendFakeTvEvent("command", { type: "pause" });
      await paused;
      const reported = await reportWhere((state) => !state.playing);
      expect(reported).toMatchObject({ title: "Generated on TV", pictureCount: 2, ended: false });
      expect(tvDocument.querySelector(".tv-note")?.textContent).toBe("Paused");

      await commands.sendFakeTvEvent("end", {});
      await cardSays(tvDocument, CODES[1] ?? "");
      expect(tvDocument.querySelector(".stage")).toBeNull();
    },
  );
});
