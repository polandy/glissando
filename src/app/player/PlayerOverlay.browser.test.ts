import { flushSync } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { CAPTION_GLIDE_MS, isGroundSlide, MILLISECONDS_PER_SECOND } from "../../player";
import { oneSlideShow } from "../../player/testing/browser-pictures";
import { OPENED_PICTURE_SHOW, redPng } from "../../player/testing/opened-pictures";
import { CONTROLS_HIDE_DELAY_MS, TOUCH_POINTER } from "../../ui-kit/controls-visibility";
import { FakeScheduler } from "../../ui-kit/testing/fake-scheduler";
import { tap } from "../../export-player/testing/touch-tap";
import { mountWithTranslator } from "../testing/mount-with-translator";
import { whenRendered } from "../testing/when-rendered";
import PlayerOverlay from "./PlayerOverlay.svelte";

let destroy = () => {};
afterEach(() => destroy());

async function openPlayer(musicTitle: string | null = null, caption?: string) {
  let closes = 0;
  const scheduler = new FakeScheduler();
  const show = await oneSlideShow();
  const slideshow =
    caption === undefined
      ? show
      : { ...show, slides: show.slides.map((slide) => ({ ...slide, caption })) };
  const mounted = mountWithTranslator(PlayerOverlay, {
    slideshow,
    musicTitle,
    onClose: () => (closes += 1),
    scheduler,
  });
  destroy = mounted.destroy;
  return { ...mounted, scheduler, closes: () => closes };
}

function press(key: string): void {
  window.dispatchEvent(new KeyboardEvent("keydown", { key, cancelable: true }));
  flushSync();
}

function playButton(target: HTMLElement): HTMLButtonElement {
  const found = target.querySelector<HTMLButtonElement>("button.play");
  if (found === null) {
    throw new Error("the player has no play/pause button");
  }
  return found;
}

describe("PlayerOverlay", () => {
  it("starts playing on open and shows the picture counter", async () => {
    const { target } = await openPlayer();

    expect(target.querySelector(".counter")?.textContent).toBe("1 / 1");
    expect(playButton(target).getAttribute("aria-label")).toBe("Pause");
  });

  it("tells screen readers the current slide's caption, politely, once it is open", async () => {
    const { target, scheduler } = await openPlayer(null, "Abends am Steg");

    scheduler.advance(0);
    flushSync();

    const region = target.querySelector('[aria-live="polite"]');
    expect(region?.textContent).toBe("Abends am Steg");
    expect(region?.closest("[inert]")).toBeNull();
  });

  it("fades the controls in the time the caption glides with them", async () => {
    const { target } = await openPlayer();

    const ui = target.querySelector(".ui");
    expect(ui).not.toBeNull();
    expect(getComputedStyle(ui as Element).transitionDuration).toBe(`${CAPTION_GLIDE_MS / 1000}s`);
  });

  it("pauses and plays again with the space bar", async () => {
    const { target } = await openPlayer();

    press(" ");
    expect(playButton(target).getAttribute("aria-label")).toBe("Abspielen");
    press(" ");
    expect(playButton(target).getAttribute("aria-label")).toBe("Pause");
  });

  it("offers the stage as a named button that toggles the controls", async () => {
    const { target } = await openPlayer();
    const stage = target.querySelector<HTMLButtonElement>("button.stage");
    const player = target.querySelector(".player");

    expect(stage?.getAttribute("aria-label")).toBe("Steuerung ein- oder ausblenden");
    stage?.click();
    flushSync();
    expect(player?.classList.contains("hidden")).toBe(true);
    stage?.click();
    flushSync();
    expect(player?.classList.contains("hidden")).toBe(false);
  });

  describe("a tap on the picture while it plays", () => {
    async function hidden() {
      const opened = await openPlayer();
      opened.scheduler.advance(CONTROLS_HIDE_DELAY_MS);
      flushSync();
      const stage = opened.target.querySelector<HTMLElement>("button.stage");
      const player = opened.target.querySelector(".player");
      if (stage === null || player === null) throw new Error("no stage");
      expect(player.classList.contains("hidden")).toBe(true);
      const shown = () => {
        flushSync();
        return !player.classList.contains("hidden");
      };
      return { ...opened, stage, shown };
    }

    it.each([true, false])(
      "by finger (with a move: %s) shows the controls until the idle delay, a second tap hides them",
      async (withMove) => {
        const { scheduler, stage, shown } = await hidden();

        tap(stage, TOUCH_POINTER, withMove);
        expect(shown()).toBe(true);
        scheduler.advance(CONTROLS_HIDE_DELAY_MS - 1);
        expect(shown()).toBe(true);
        scheduler.advance(1);
        expect(shown()).toBe(false);

        tap(stage, TOUCH_POINTER, withMove);
        expect(shown()).toBe(true);
        tap(stage, TOUCH_POINTER, withMove);
        expect(shown()).toBe(false);
      },
    );

    it("by mouse still shows on the move and toggles on the click", async () => {
      const { stage, shown } = await hidden();

      tap(stage, "mouse", true);
      expect(shown()).toBe(false);
      tap(stage, "mouse", false);
      expect(shown()).toBe(true);
    });
  });

  it("closes with Esc and with ✕", async () => {
    const { target, closes } = await openPlayer();

    press("Escape");
    target.querySelector<HTMLButtonElement>('button[aria-label="Schließen (Esc)"]')?.click();

    expect(closes()).toBe(2);
  });

  it("shows the music title only when there is music", async () => {
    const withMusic = await openPlayer("Sommer am See.mp3");
    expect(withMusic.target.querySelector(".music")?.textContent).toContain("Sommer am See.mp3");
    destroy();

    const withoutMusic = await openPlayer();
    expect(withoutMusic.target.querySelector(".counter")).not.toBeNull();
    expect(withoutMusic.target.querySelector(".music")).toBeNull();
  });

  it("frees the player's drawing surface when it closes", async () => {
    const { target } = await openPlayer();
    const stage = target.querySelector(".stage");
    expect(stage?.childElementCount).toBeGreaterThan(0);

    destroy();

    expect(stage?.childElementCount).toBe(0);
  });

  it("tells each slide as it comes on screen", () => {
    const slide = OPENED_PICTURE_SHOW.slides[0];
    if (slide === undefined) throw new Error("the fixture has no slide");
    const told: number[] = [];
    const mounted = mountWithTranslator(PlayerOverlay, {
      slideshow: { ...OPENED_PICTURE_SHOW, slides: [slide, slide, slide] },
      openPicture: () => new Promise<Blob>(() => undefined),
      onSlide: (index: number) => told.push(index),
      onClose: () => undefined,
      scheduler: new FakeScheduler(),
    });
    destroy = mounted.destroy;
    flushSync();

    press("ArrowRight");

    expect(mounted.target.querySelector(".counter")?.textContent).toBe("2 / 3");
    expect(told).toEqual([0, 1]);
  });

  it("says a picture could not be loaded when opening it fails", async () => {
    const opened: string[] = [];
    const mounted = mountWithTranslator(PlayerOverlay, {
      slideshow: OPENED_PICTURE_SHOW,
      openPicture: (src: string) => {
        opened.push(src);
        return Promise.reject(new Error("the picture is gone from storage"));
      },
      onClose: () => undefined,
      scheduler: new FakeScheduler(),
    });
    destroy = mounted.destroy;

    const alert = await whenRendered(mounted.target, "[role=alert]");

    const firstSlide = OPENED_PICTURE_SHOW.slides[0];
    expect(opened).toContain(
      firstSlide !== undefined && !isGroundSlide(firstSlide) ? firstSlide.image.src : undefined,
    );
    expect(alert.textContent).toContain("Ein Bild konnte nicht geladen werden.");
  });

  it("shows the failure its caller makes of a picture's error", async () => {
    const gone = new Error("Immich is not answering");
    const causes: unknown[] = [];
    const mounted = mountWithTranslator(PlayerOverlay, {
      slideshow: OPENED_PICTURE_SHOW,
      openPicture: () => Promise.reject(gone),
      pictureFailure: (cause: unknown) => {
        causes.push(cause);
        return "immich";
      },
      onClose: () => undefined,
      scheduler: new FakeScheduler(),
    });
    destroy = mounted.destroy;

    const alert = await whenRendered(mounted.target, "[role=alert]");

    expect(alert.textContent).toContain("Immich antwortet nicht");
    expect(causes).toEqual([gone]);
  });

  it("is busy while it waits for its pictures, and no longer once it plays", async () => {
    const picture = await redPng();
    let deliver: (blob: Blob) => void = () => undefined;
    const mounted = mountWithTranslator(PlayerOverlay, {
      slideshow: OPENED_PICTURE_SHOW,
      openPicture: () => new Promise<Blob>((resolve) => (deliver = resolve)),
      onClose: () => undefined,
      scheduler: new FakeScheduler(),
    });
    destroy = mounted.destroy;
    flushSync();

    const dialog = mounted.target.querySelector("[role=dialog]");
    expect(dialog?.getAttribute("aria-busy")).toBe("true");

    deliver(picture);
    await whenRendered(mounted.target, "[role=dialog][aria-busy=false]");
    expect(playButton(mounted.target).getAttribute("aria-label")).toBe("Pause");
  });

  it("starts at the time it is given", async () => {
    const show = await oneSlideShow();
    const twoSlides = { ...show, slides: [...show.slides, ...show.slides] };
    const secondStart = (show.slides[0]?.durationMs ?? 0) / MILLISECONDS_PER_SECOND;
    const mounted = mountWithTranslator(PlayerOverlay, {
      slideshow: twoSlides,
      startAt: secondStart,
      onClose: () => undefined,
      scheduler: new FakeScheduler(),
    });
    destroy = mounted.destroy;

    const counter = await whenRendered(mounted.target, ".counter");

    expect(counter.textContent).toBe("2 / 2");
  });

  it("hints that a clip was refused, keeps playing and drops the hint after a while", async () => {
    const slide = OPENED_PICTURE_SHOW.slides[0];
    if (slide === undefined) throw new Error("the fixture has no slide");
    const scheduler = new FakeScheduler();
    const mounted = mountWithTranslator(PlayerOverlay, {
      slideshow: {
        ...OPENED_PICTURE_SHOW,
        slides: [{ ...slide, video: { src: "v.mp4", startMs: 0, endMs: 1000, volume: 1 } }, slide],
      },
      openPicture: async () => redPng(),
      readVideo: async () => new Blob(["not a video"], { type: "video/mp4" }),
      onClose: () => undefined,
      scheduler,
    });
    destroy = mounted.destroy;

    const hint = await whenRendered(mounted.target, ".clip-notice");

    expect(hint.textContent).toContain("Ein Video konnte nicht abgespielt werden");
    expect(hint.getAttribute("role")).toBe("status");
    expect(mounted.target.querySelector(".card-layer")).toBeNull();
    expect(playButton(mounted.target).getAttribute("aria-label")).toBe("Pause");

    scheduler.advance(6000);
    flushSync();
    expect(mounted.target.querySelector(".clip-notice")).toBeNull();
  });
});
