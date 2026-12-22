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

describe("createPagePlayer", () => {
  it("starts the decode worker with the factory it is given", async () => {
    view = createPageView(document.body, {
      stateRoot: document.documentElement,
      title: OPENED_PICTURE_SHOW.title,
      copy: COPY,
      withFullScreen: false,
      withMusic: false,
    });
    view.stage.style.cssText = "position:fixed;inset:0";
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
});
