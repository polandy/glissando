import { afterEach, describe, expect, it, vi } from "vitest";
import { createMusicAudioContext } from "../player/browser/platform";
import { startPictureDecodeWorker } from "../player/browser/start-picture-decode-worker";
import {
  OPENED_PICTURE_SHOW,
  openingOnly,
  PICTURE_ID,
  redPng,
} from "../player/testing/opened-pictures";
import { TimelineChangedError } from "../player/same-timeline";
import type { Slideshow } from "../player/slideshow";
import { SlideshowPlayer } from "../player/slideshow-player";
import { MutableMusicOutput } from "./mutable-music-output";
import { createPagePlayer } from "./page-player";
import type { PagePlayer, PagePlayerHooks, PlayablePage } from "./page-player";
import { createPageView, type PageView, type PageViewOptions } from "./page-view";

let view: PageView | null = null;
let player: PagePlayer | null = null;
let hostElements: readonly HTMLElement[] = [];
afterEach(() => {
  player?.dispose();
  view?.remove();
  for (const element of hostElements) element.remove();
  hostElements = [];
  Reflect.deleteProperty(document, "fullscreenEnabled");
  Reflect.deleteProperty(document.documentElement, "requestFullscreen");
  vi.restoreAllMocks();
});

const VIEW_OPTIONS: Omit<PageViewOptions, "stateRoot"> = {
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

function openView(): PageView {
  const stateRoot = document.documentElement;
  const opened = createPageView(document.body, { stateRoot, ...VIEW_OPTIONS });
  opened.stage.style.cssText = "position:fixed;inset:0";
  return opened;
}

/** A view in a host's page: its container ends above the window's bottom edge. */
function embeddedView(options = VIEW_OPTIONS) {
  const container = document.createElement("div");
  container.style.cssText = "position:relative;width:320px;height:180px;margin-bottom:2000px";
  document.body.append(container);
  hostElements = [container];
  const embedded = createPageView(container, { stateRoot: container, ...options });
  embedded.stage.style.cssText = "position:absolute;inset:0";
  embedded.controls.style.cssText = "position:absolute;left:0;right:0;top:100px;height:40px";
  return { view: embedded, container };
}

async function playable(slideshow: Slideshow): Promise<PlayablePage> {
  return { slideshow, openPicture: openingOnly(PICTURE_ID, await redPng()) };
}

function playerIn(shownView: PageView, hooks: PagePlayerHooks = {}): PagePlayer {
  view = shownView;
  const music = new MutableMusicOutput(createMusicAudioContext);
  player = createPagePlayer(view, music, startPictureDecodeWorker, hooks);
  return player;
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

/** Plays in an embedded view until the captions are first lifted, by `lifted` pixels. */
async function playEmbedded() {
  const embedded = embeddedView();
  const insets = captureInsets();
  const created = playerIn(embedded.view);
  const firstLift = insets.next((inset) => inset > 0);
  created.show(await playable(OPENED_PICTURE_SHOW), { atSeconds: 0, play: true });
  return { player: created, container: embedded.container, insets, lifted: await firstLift };
}

const TWO_SLIDES: Slideshow = {
  ...OPENED_PICTURE_SHOW,
  slides: [...OPENED_PICTURE_SHOW.slides, ...OPENED_PICTURE_SHOW.slides],
};

/** A player in `shownView`, paused at the start, where its keys act. */
async function showPaused(shownView: PageView): Promise<PagePlayer> {
  const created = playerIn(shownView);
  created.show(await playable(TWO_SLIDES));
  shownView.showState("paused");
  return created;
}

/** False when the player took the key: it prevents the default of each key it acts on. */
function press(target: Element, key: string): boolean {
  const init = { key, bubbles: true, cancelable: true };
  return target.dispatchEvent(new KeyboardEvent("keydown", init));
}

/** A page player that records the slides its hook is told; `told(n)` settles at the n-th. */
function playerTellingSlides() {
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

describe("createPagePlayer", () => {
  it("starts the decode worker with the factory it is given", async () => {
    view = openView();
    let started = () => {};
    const factoryCalled = new Promise<void>((resolve) => {
      started = resolve;
    });
    player = createPagePlayer(view, new MutableMusicOutput(createMusicAudioContext), () => {
      started();
      return startPictureDecodeWorker();
    });

    player.show(await playable(OPENED_PICTURE_SHOW));

    await expect(factoryCalled).resolves.toBeUndefined();
  });

  it("tells the first slide once the player can play", async () => {
    const telling = playerTellingSlides();
    const page = await playable(TWO_SLIDES);

    telling.player.show(page);
    expect(telling.slides).toEqual([]);

    await telling.told(1);
    expect(telling.slides).toEqual([0]);
  });

  it("tells the slide a seek lands on, once", async () => {
    const telling = playerTellingSlides();
    telling.player.show(await playable(TWO_SLIDES));
    await telling.told(1);

    const [, secondStart] = telling.player.pictureStarts;
    if (secondStart === undefined) throw new Error("the slideshow has no second slide");
    telling.player.seek(secondStart);

    // The seek's events are dispatched in one task, so a second call would be recorded by now.
    await telling.told(2);
    expect(telling.slides).toEqual([0, 1]);
  });

  it("tells the first slide again for the next slideshow shown", async () => {
    const telling = playerTellingSlides();
    const page = await playable(TWO_SLIDES);
    telling.player.show(page);
    await telling.told(1);

    telling.player.show(page);

    await telling.told(2);
    expect(telling.slides).toEqual([0, 0]);
  });

  it("hands a recomposed page to the shown player, which refuses another timeline", async () => {
    const telling = playerTellingSlides();
    const page = await playable(TWO_SLIDES);
    const otherTimeline = await playable(OPENED_PICTURE_SHOW);
    telling.player.show(page);
    await telling.told(1);

    expect(() => telling.player.updateUpcoming(page)).not.toThrow();
    expect(() => telling.player.updateUpcoming(otherTimeline)).toThrow(TimelineChangedError);
  });

  it("refuses a recomposed page before the first show", async () => {
    const { player: unshown } = playerTellingSlides();
    const page = await playable(TWO_SLIDES);

    expect(() => unshown.updateUpcoming(page)).toThrow(/no player yet/);
  });

  it("lifts the captions above the controls of its own stage, not of the window", async () => {
    const { lifted } = await playEmbedded();

    expect(lifted).toBe(80);
  });

  it("lifts them again when only the stage changes size", async () => {
    const { player: playing, container, insets, lifted } = await playEmbedded();
    const windowResized = vi.fn<() => void>();
    window.addEventListener("resize", windowResized);
    // Paused, the controls stay: playing, they would hide after a while and lower the captions.
    playing.pause();

    const next = insets.next((inset) => inset !== lifted);
    container.style.height = "160px";

    await expect(next).resolves.toBe(60);
    window.removeEventListener("resize", windowResized);
    expect(windowResized).not.toHaveBeenCalled();
  });

  it("takes a key pressed inside its root", async () => {
    const { view: embedded } = embeddedView();
    const paused = await showPaused(embedded);

    expect(press(embedded.stage, "ArrowRight")).toBe(false);
    expect(paused.currentTime).toBe(5);
  });

  it("leaves a key pressed outside its root to the host page", async () => {
    const { view: embedded } = embeddedView();
    const paused = await showPaused(embedded);
    expect(press(embedded.stage, "ArrowRight")).toBe(false);
    const reached = paused.currentTime;

    expect(press(document.body, "ArrowRight")).toBe(true);
    expect(paused.currentTime).toBe(reached);
  });

  it("takes a key pressed after Play hid the button that had the focus", async () => {
    const { view: embedded } = embeddedView({ ...VIEW_OPTIONS, holdsFocus: true });
    await showPaused(embedded);
    embedded.showState("start");
    embedded.bigPlay.focus();
    embedded.showState("playing");

    expect(document.activeElement).not.toBe(embedded.bigPlay);
    expect(press(document.activeElement ?? document.body, "ArrowRight")).toBe(false);
  });

  it("takes a key pressed anywhere on a whole page", async () => {
    const paused = await showPaused(openView());

    expect(press(document.body, "ArrowRight")).toBe(false);
    expect(paused.currentTime).toBe(5);
  });

  it("shows its controls on a pointer move inside its root, not on one outside", async () => {
    const { view: embedded, container } = embeddedView();
    await showPaused(embedded);
    embedded.stage.click();
    expect(container.dataset["controls"]).toBe("hidden");

    document.body.dispatchEvent(new PointerEvent("pointermove", { bubbles: true }));
    expect(container.dataset["controls"]).toBe("hidden");

    embedded.stage.dispatchEvent(new PointerEvent("pointermove", { bubbles: true }));
    expect(container.dataset["controls"]).toBe("shown");
  });

  it("takes its root full screen, not the document", async () => {
    const { view: embedded, container } = embeddedView({ ...VIEW_OPTIONS, withFullScreen: true });
    await showPaused(embedded);
    Object.defineProperty(document, "fullscreenEnabled", { configurable: true, value: true });
    const rootRequest = vi.fn(() => Promise.resolve());
    const documentRequest = vi.fn(() => Promise.resolve());
    container.requestFullscreen = rootRequest;
    document.documentElement.requestFullscreen = documentRequest;

    embedded.fullScreen?.click();

    expect(rootRequest).toHaveBeenCalledOnce();
    expect(documentRequest).not.toHaveBeenCalled();
  });
});
