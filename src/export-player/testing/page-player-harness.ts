import type { Scheduler } from "../../ui-kit/scheduler";
import { vi } from "vitest";
import {
  OPENED_PICTURE_SHOW,
  openingOnly,
  PICTURE_ID,
  redPng,
} from "../../player/testing/opened-pictures";
import { createMusicAudioContext } from "../../player/browser/platform";
import { startPictureDecodeWorker } from "../../player/browser/start-picture-decode-worker";
import type { Slideshow } from "../../player/slideshow";
import { SlideshowPlayer } from "../../player/slideshow-player";
import tokensCss from "../../styles/tokens.css?raw";
import pageCss from "../page.css?raw";
import { MutableMusicOutput } from "../mutable-music-output";
import { createPagePlayer } from "../page-player";
import type { PagePlayer, PagePlayerHooks, PlayablePage } from "../page-player";
import { createPageView, type PageView, type PageViewOptions } from "../page-view";

/** Views, slideshows and stand-ins for the tests of createPagePlayer. */

export const VIEW_OPTIONS: Omit<PageViewOptions, "stateRoot"> = {
  title: OPENED_PICTURE_SHOW.title,
  copy: {
    eyebrow: "Slideshow",
    summary: "1 picture · 0:05",
    madeWith: "Made with Glissando",
    sampleMusicCredit: "",
    play: "Play",
    pause: "Pause",
    mute: "Mute",
    unmute: "Unmute",
    fullScreen: "Full screen",
    timeline: "Timeline",
    playAgain: "Play again",
    cannotPlay: "This slideshow cannot play.",
  },
  withFullScreen: false,
  withMusic: false,
};

/** The options of a page that asks for a close control. */
export const CLOSABLE = { ...VIEW_OPTIONS, closeLabel: "Close" };

export function openView(options = VIEW_OPTIONS): PageView {
  const stateRoot = document.documentElement;
  const opened = createPageView(document.body, { stateRoot, ...options });
  opened.stage.style.cssText = "position:fixed;inset:0";
  return opened;
}

const hostElements: HTMLElement[] = [];

/** A view in a host's page: its container ends above the window's bottom edge. */
export function embeddedView(options = VIEW_OPTIONS) {
  const container = document.createElement("div");
  container.style.cssText = "position:relative;width:320px;height:180px;margin-bottom:2000px";
  document.body.append(container);
  hostElements.push(container);
  const embedded = createPageView(container, { stateRoot: container, ...options });
  embedded.stage.style.cssText = "position:absolute;inset:0";
  embedded.controls.style.cssText = "position:absolute;left:0;right:0;top:100px;height:40px";
  return { view: embedded, container };
}

export async function playable(slideshow: Slideshow): Promise<PlayablePage> {
  return { slideshow, openPicture: openingOnly(PICTURE_ID, await redPng()) };
}

/** Takes the insets the player is given to glide to; `next` settles at the next one that matches. */
function captureInsets() {
  let arrived: (inset: number) => void = () => {};
  const setter = vi.spyOn(SlideshowPlayer.prototype, "captionInset", "set");
  setter.mockImplementation((inset) => arrived(inset));
  return {
    next: (matches: (inset: number) => boolean) =>
      new Promise<number>((resolve) => {
        arrived = (inset) => {
          if (matches(inset)) resolve(inset);
        };
      }),
  };
}

export const TWO_SLIDES: Slideshow = {
  ...OPENED_PICTURE_SHOW,
  slides: [...OPENED_PICTURE_SHOW.slides, ...OPENED_PICTURE_SHOW.slides],
};

const TEN_MINUTES_MS = 600_000;

/** Still playing whenever a case looks at it. */
export const ENDLESS: Slideshow = {
  ...OPENED_PICTURE_SHOW,
  slides: OPENED_PICTURE_SHOW.slides.map((slide) => ({ ...slide, durationMs: TEN_MINUTES_MS })),
};

/** False when the player took the key: it prevents the default of each key it acts on. */
export function press(target: Element, key: string): boolean {
  const init = { key, bubbles: true, cancelable: true };
  return target.dispatchEvent(new KeyboardEvent("keydown", init));
}

const openPages: { readonly player: PagePlayer; readonly view: PageView }[] = [];

export function playerIn(
  shownView: PageView,
  hooks: PagePlayerHooks = {},
  scheduler?: Scheduler,
): PagePlayer {
  const music = new MutableMusicOutput(createMusicAudioContext);
  const player = createPagePlayer(
    shownView,
    music,
    startPictureDecodeWorker,
    hooks,
    undefined,
    scheduler,
  );
  openPages.push({ player, view: shownView });
  return player;
}

/** Plays in an embedded view until the captions are first lifted, by `lifted` pixels. */
export async function playEmbedded() {
  const embedded = embeddedView();
  const insets = captureInsets();
  const created = playerIn(embedded.view);
  const firstLift = insets.next((inset) => inset > 0);
  created.show(await playable(OPENED_PICTURE_SHOW), { atSeconds: 0, play: true });
  return { player: created, container: embedded.container, insets, lifted: await firstLift };
}

/** A player in `shownView`, paused at the start, where its keys act. */
export async function showPaused(
  shownView: PageView,
  hooks?: PagePlayerHooks,
): Promise<PagePlayer> {
  const created = playerIn(shownView, hooks);
  created.show(await playable(TWO_SLIDES));
  shownView.showState("paused");
  return created;
}

export function closeButton(shownView: PageView): HTMLButtonElement {
  if (shownView.close === null) throw new Error("the view has no close button");
  return shownView.close;
}

/** A paused page with a close control, and what its hook is told. */
export async function closable() {
  const shownView = openView(CLOSABLE);
  const close = vi.fn<() => void>();
  await showPaused(shownView, { close });
  return { view: shownView, button: closeButton(shownView), close };
}

/** A page player that records the slides its hook is told; `told(n)` settles at the n-th. */
export function playerTellingSlides() {
  const slides: number[] = [];
  const waiting = new Map<number, () => void>();
  const created = playerIn(openView(), {
    slide: (index) => {
      slides.push(index);
      waiting.get(slides.length)?.();
    },
  });
  const told = (count: number) =>
    new Promise<void>((resolve) => {
      if (slides.length >= count) resolve();
      else waiting.set(count, resolve);
    });
  return { player: created, slides, told };
}

/** The page's own stylesheet, for a case that reads what the viewer sees. */
export function addPageStyles(): void {
  const style = document.createElement("style");
  style.textContent = `${tokensCss}\n${pageCss}`;
  document.head.append(style);
  hostElements.push(style);
}

/** The element's opacity once its fade has ended. */
export function fadedOpacity(element: HTMLElement): string {
  for (const fade of element.getAnimations()) fade.finish();
  return getComputedStyle(element).opacity;
}

/** A picture that stays loading until `fail`. */
export function heldPicture() {
  const { promise, reject } = Promise.withResolvers<Blob>();
  return { open: () => promise, fail: () => reject(new Error("the picture is gone")) };
}

/** Stands in for the browser's full screen, which needs a gesture; undone by closePages. */
export function fakeFullscreen(element: Element) {
  let current: Element | null = element;
  Object.defineProperty(document, "fullscreenElement", {
    configurable: true,
    get: () => current,
  });
  const exit = vi.fn(() => {
    current = null;
    return Promise.resolve();
  });
  Object.defineProperty(document, "exitFullscreen", { configurable: true, value: exit });
  return { exit };
}

/** Undoes everything the helpers above put into the test page. */
export function closePages(): void {
  for (const { player, view } of openPages.splice(0)) {
    player.dispose();
    view.remove();
  }
  for (const element of hostElements.splice(0)) element.remove();
  for (const name of ["fullscreenEnabled", "fullscreenElement", "exitFullscreen"]) {
    Reflect.deleteProperty(document, name);
  }
  Reflect.deleteProperty(document.documentElement, "requestFullscreen");
}
