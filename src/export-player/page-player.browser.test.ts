import { afterEach, describe, expect, it, vi } from "vitest";
import type { PageCopy } from "../html-export/page-contract";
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
import { createPagePlayer, type PagePlayer } from "./page-player";
import { createPageView, type PageView } from "./page-view";

const COPY: PageCopy = {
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
};

let view: PageView | null = null;
let player: PagePlayer | null = null;
let hostElements: readonly HTMLElement[] = [];
afterEach(() => {
  player?.dispose();
  view?.remove();
  for (const element of hostElements) element.remove();
  hostElements = [];
  vi.restoreAllMocks();
});

const VIEW_OPTIONS = {
  title: OPENED_PICTURE_SHOW.title,
  copy: COPY,
  withFullScreen: false,
  withMusic: false,
};

function openView(): PageView {
  const opened = createPageView(document.body, {
    stateRoot: document.documentElement,
    ...VIEW_OPTIONS,
  });
  opened.stage.style.cssText = "position:fixed;inset:0";
  return opened;
}

/** A view in a host's page: its container ends above the window's bottom edge. */
function embeddedView(): { readonly view: PageView; readonly container: HTMLElement } {
  const container = document.createElement("div");
  container.style.cssText = "position:relative;width:320px;height:180px";
  const below = document.createElement("div");
  below.style.height = "2000px";
  document.body.append(container, below);
  hostElements = [container, below];
  const embedded = createPageView(container, { stateRoot: container, ...VIEW_OPTIONS });
  embedded.stage.style.cssText = "position:absolute;inset:0";
  embedded.controls.style.cssText = "position:absolute;left:0;right:0;top:100px;height:40px";
  return { view: embedded, container };
}

/** Takes the insets the player is given to glide to; `next` settles at the next one that matches. */
function captureInsets() {
  let waiting: { matches: (inset: number) => boolean; resolve: (inset: number) => void } | null =
    null;
  vi.spyOn(SlideshowPlayer.prototype, "captionInset", "set").mockImplementation((inset) => {
    if (waiting?.matches(inset) !== true) return;
    waiting.resolve(inset);
    waiting = null;
  });
  return {
    next: (matches: (inset: number) => boolean) =>
      new Promise<number>((resolve) => {
        waiting = { matches, resolve };
      }),
  };
}

/** Plays in an embedded view until the captions are first lifted, by `lifted` pixels. */
async function playEmbedded() {
  const embedded = embeddedView();
  view = embedded.view;
  const insets = captureInsets();
  const created = createPagePlayer(
    view,
    new MutableMusicOutput(createMusicAudioContext),
    startPictureDecodeWorker,
  );
  player = created;
  const openPicture = openingOnly(PICTURE_ID, await redPng());
  const firstLift = insets.next((inset) => inset > 0);
  created.show({ slideshow: OPENED_PICTURE_SHOW, openPicture }, { atSeconds: 0, play: true });
  const lifted = await firstLift;
  return { player: created, container: embedded.container, insets, lifted };
}

const TWO_SLIDES: Slideshow = {
  ...OPENED_PICTURE_SHOW,
  slides: [...OPENED_PICTURE_SHOW.slides, ...OPENED_PICTURE_SHOW.slides],
};

/** A page player that records the slides its hook is told; `told(n)` settles at the n-th. */
function playerTellingSlides() {
  const slides: number[] = [];
  const waiting = new Map<number, () => void>();
  view = openView();
  const created = createPagePlayer(
    view,
    new MutableMusicOutput(createMusicAudioContext),
    startPictureDecodeWorker,
    {
      slide: (index) => {
        slides.push(index);
        waiting.get(slides.length)?.();
      },
    },
  );
  player = created;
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

    player.show({
      slideshow: OPENED_PICTURE_SHOW,
      openPicture: openingOnly(PICTURE_ID, await redPng()),
    });

    await expect(factoryCalled).resolves.toBeUndefined();
  });

  it("tells the first slide once the player can play", async () => {
    const telling = playerTellingSlides();
    const openPicture = openingOnly(PICTURE_ID, await redPng());

    telling.player.show({ slideshow: TWO_SLIDES, openPicture });
    expect(telling.slides).toEqual([]);

    await telling.told(1);
    expect(telling.slides).toEqual([0]);
  });

  it("tells the slide a seek lands on, once", async () => {
    const telling = playerTellingSlides();
    const openPicture = openingOnly(PICTURE_ID, await redPng());
    telling.player.show({ slideshow: TWO_SLIDES, openPicture });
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
    const page = {
      slideshow: TWO_SLIDES,
      openPicture: openingOnly(PICTURE_ID, await redPng()),
    };
    telling.player.show(page);
    await telling.told(1);

    telling.player.show(page);

    await telling.told(2);
    expect(telling.slides).toEqual([0, 0]);
  });

  it("hands a recomposed page to the shown player, which refuses another timeline", async () => {
    const telling = playerTellingSlides();
    const openPicture = openingOnly(PICTURE_ID, await redPng());
    const page = { slideshow: TWO_SLIDES, openPicture };
    telling.player.show(page);
    await telling.told(1);

    expect(() => telling.player.updateUpcoming(page)).not.toThrow();
    expect(() =>
      telling.player.updateUpcoming({ slideshow: OPENED_PICTURE_SHOW, openPicture }),
    ).toThrow(TimelineChangedError);
  });

  it("refuses a recomposed page before the first show", async () => {
    const { player: unshown } = playerTellingSlides();
    const openPicture = openingOnly(PICTURE_ID, await redPng());

    expect(() => unshown.updateUpcoming({ slideshow: TWO_SLIDES, openPicture })).toThrow(
      /no player yet/,
    );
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
});
