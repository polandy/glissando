import { afterEach, describe, expect, it } from "vitest";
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
afterEach(() => {
  player?.dispose();
  view?.remove();
});

function openView(): PageView {
  const opened = createPageView(document.body, {
    stateRoot: document.documentElement,
    title: OPENED_PICTURE_SHOW.title,
    copy: COPY,
    withFullScreen: false,
    withMusic: false,
  });
  opened.stage.style.cssText = "position:fixed;inset:0";
  return opened;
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
});
