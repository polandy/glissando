import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { createMusicAudioContext } from "../player/browser/platform";
import { startPictureDecodeWorker } from "../player/browser/start-picture-decode-worker";
import { OPENED_PICTURE_SHOW } from "../player/testing/opened-pictures";
import { TimelineChangedError } from "../player/same-timeline";
import { MutableMusicOutput } from "./mutable-music-output";
import { createPagePlayer } from "./page-player";
import type { PagePlayer } from "./page-player";
import type { PageView } from "./page-view";
import { stateReached } from "./testing/page-frame";
import {
  addPageStyles,
  CLOSABLE,
  closable,
  closeButton,
  closePages,
  embeddedView,
  ENDLESS,
  fakeFullscreen,
  openView,
  playable,
  playEmbedded,
  playerIn,
  playerTellingSlides,
  press,
  showPaused,
  TWO_SLIDES,
  VIEW_OPTIONS,
} from "./testing/page-player-harness";

let view: PageView | null = null;
let player: PagePlayer | null = null;
afterEach(() => {
  player?.dispose();
  view?.remove();
  closePages();
  vi.restoreAllMocks();
});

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

  it("tells the close hook on a click and on Escape, once each", async () => {
    const { button, close } = await closable();

    button.click();
    expect(close).toHaveBeenCalledTimes(1);

    expect(press(document.body, "Escape")).toBe(false);
    expect(close).toHaveBeenCalledTimes(2);
  });

  it("leaves Escape to the browser on a page without a close control", async () => {
    const close = vi.fn<() => void>();
    const shownView = openView();
    await showPaused(shownView, { close });
    expect(press(document.body, "ArrowRight")).toBe(false);

    expect(press(document.body, "Escape")).toBe(true);
    expect(close).not.toHaveBeenCalled();
  });

  it("closes on Space on the close button without pausing", async () => {
    let closed = () => {};
    const told = new Promise<void>((resolve) => {
      closed = resolve;
    });
    const shownView = openView(CLOSABLE);
    const playing = playerIn(shownView, { close: () => closed() });
    const reached = stateReached(document, "playing", []);
    playing.show(await playable(ENDLESS), { atSeconds: 0, play: true });
    await reached;
    shownView.close?.focus();

    await userEvent.keyboard(" ");

    await told;
    expect(playing.paused).toBe(false);
  });

  it("leaves fullscreen on the first Escape and closes on the next", async () => {
    const { close } = await closable();
    const { exit } = fakeFullscreen(document.documentElement);

    expect(press(document.body, "Escape")).toBe(false);
    expect(exit).toHaveBeenCalledOnce();
    expect(close).not.toHaveBeenCalled();

    expect(press(document.body, "Escape")).toBe(false);
    expect(exit).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledOnce();
  });

  it("leaves its own full screen on a click on Close, not the host's", async () => {
    const { button, close } = await closable();
    const hosts = fakeFullscreen(document.body);
    button.click();
    expect(close).toHaveBeenCalledTimes(1);
    expect(hosts.exit).not.toHaveBeenCalled();

    const own = fakeFullscreen(document.documentElement);
    button.click();
    expect(close).toHaveBeenCalledTimes(2);
    expect(own.exit).toHaveBeenCalledOnce();
  });

  it("keeps the controls while the close button has the keyboard focus", async () => {
    const { view: shownView, button } = await closable();
    const controls = () => document.documentElement.dataset["controls"];
    shownView.stage.click();
    expect(controls()).toBe("hidden");
    // A key press first, so that the engines show the focus the script then sets.
    await userEvent.keyboard("{Shift}");

    button.focus();
    expect(button.matches(":focus-visible")).toBe(true);
    expect(controls()).toBe("shown");
    shownView.stage.click();
    expect(controls()).toBe("shown");

    button.blur();
    shownView.stage.click();
    expect(controls()).toBe("hidden");
  });

  it("keeps the close button visible after an error during faded playback", async () => {
    addPageStyles();
    const shownView = openView(CLOSABLE);
    const button = closeButton(shownView);
    const opacity = () => {
      for (const fade of button.getAnimations()) fade.finish();
      return getComputedStyle(button).opacity;
    };
    let failPicture = () => {};
    const openPicture = () =>
      new Promise<Blob>((_, reject) => {
        failPicture = () => reject(new Error("the picture is gone"));
      });
    playerIn(shownView).show({ slideshow: OPENED_PICTURE_SHOW, openPicture });
    shownView.showState("playing");
    shownView.stage.click();
    expect(opacity()).toBe("0");

    const failed = stateReached(document, "error", []);
    failPicture();
    await failed;

    expect(document.documentElement.dataset["controls"]).toBe("hidden");
    expect(opacity()).toBe("1");
  });
});
