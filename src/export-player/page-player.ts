// Player wiring shared by the exported and the share page; see docs/dev/html_export/CODE.md.
import { captionInset, captionInsetMotion } from "../ui-kit/caption-inset";
import { ControlsVisibility, KEYBOARD_FOCUS, tapReveal } from "../ui-kit/controls-visibility";
import { exitFullscreen, isFullscreen, toggleFullscreen } from "../ui-kit/fullscreen";
import { REDUCED_MOTION_QUERY } from "../ui-kit/reduced-motion";
import { browserScheduler, type Scheduler } from "../ui-kit/scheduler";
import { createBrowserPlayer, type BrowserPlayer } from "../player/browser-player";
import type { DecodeClipSound } from "../player/browser/open-video";
import type { OpenPicture } from "../player/browser/picture-loader";
import type { PictureDecodeWorker } from "../player/browser/worker-picture-decoder";
import type { Slideshow } from "../player/slideshow";
import { slideBoundaries, slideIndexAt } from "../player/slide-boundaries";
import type { MutableMusicOutput } from "./mutable-music-output";
import { onSizeChange } from "./on-size-change";
import { attachPlayerEvents } from "./page-player-events";
import {
  CLOSE_ACTION,
  pageKeyAction,
  SPACE_KEY,
  timelineKeyAction,
  type PageAction,
} from "./page-keys";
import { wireTimeline } from "./page-timeline";
import type { PageView } from "./page-view";
import { SEEK_STEP_SECONDS, seekBy } from "./seek";

/** What the page plays: the slideshow, its tracks' `src` playable URLs, and its pictures. */
export interface PlayablePage {
  readonly slideshow: Slideshow;
  readonly openPicture: OpenPicture;
  /** Absent for a slideshow without video slides. */
  readonly readVideo?: (src: string) => Promise<Blob>;
}

export interface PagePlayerHooks {
  /** Play on the start or end card once the gesture unlocked music; without it, plays at once. */
  readonly start?: (play: () => void) => void;
  /** A picture that failed to load, at the player's time; true when the page took care of it. */
  readonly pictureFailed?: (cause: unknown, atSeconds: number) => boolean;
  /** The player waits for a picture it hasn't prepared yet, or has stopped waiting. */
  readonly waiting?: (waiting: boolean) => void;
  /** The playback changed, for a page that reports it (the TV page). */
  readonly changed?: (change: PageChange) => void;
  /** The slide the player has reached, by index into the slideshow's slides; told once per change, first when the player can play. */
  readonly slide?: (index: number) => void;
  /** The viewer closed the slideshow, by the close button or Escape; the page disposes the player. */
  readonly close?: () => void;
}

/** `time` covers every frame and seek; `refused` is the browser refusing to start the music. */
export type PageChange = "playing" | "pause" | "ended" | "time" | "refused";

/** Beyond `show`, the TV page drives the rest (tv_remote/TV_PAGE.md); those throw before it. */
export interface PagePlayer {
  /** Plays `page` from now on: from `atSeconds` (0), at once when `play`, else paused. */
  show(page: PlayablePage, from?: { readonly atSeconds: number; readonly play: boolean }): void;
  /** Shows `page`, the shown one composed again, on the slides that have not begun. */
  updateUpcoming(page: PlayablePage): void;
  readonly paused: boolean;
  readonly ended: boolean;
  readonly currentTime: number;
  readonly duration: number;
  /** Where each picture of the shown slideshow starts, in seconds. */
  readonly pictureStarts: readonly number[];
  /** The music's master volume, 0 to 1. */
  volume: number;
  /** The browser refused to start the music, since the last attempt to play. */
  readonly playRefused: boolean;
  play(): void;
  pause(): void;
  seek(seconds: number): void;
  /** Stops the player and the page's listeners for good; the view stays the caller's. */
  dispose(): void;
}

/**
 * Wires `view` to a player, which `show` creates and replaces.
 * startDecodeWorker starts the picture decode worker; a self-contained page passes the inline one.
 */
export function createPagePlayer(
  view: PageView,
  music: MutableMusicOutput,
  startDecodeWorker: () => PictureDecodeWorker,
  hooks: PagePlayerHooks = {},
  decodeClipSound?: DecodeClipSound,
  scheduler: Scheduler = browserScheduler,
): PagePlayer {
  let shown: { readonly player: BrowserPlayer; readonly detach: AbortController } | null = null;
  let pictureStarts: readonly number[] = [];
  let playRefused = false;
  const pageListeners = new AbortController();
  const listening = { signal: pageListeners.signal };
  const player = (): BrowserPlayer => {
    if (shown === null) throw new Error("the page has no player yet; show a slideshow first");
    return shown.player;
  };

  const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY);
  let insetPlaced = false;
  const placeCaptions = (visible: boolean) => {
    if (shown === null) return;
    const barHeight =
      view.stage.getBoundingClientRect().bottom - view.controls.getBoundingClientRect().top;
    const inset = captionInset(
      visible && !view.controls.hidden,
      { height: barHeight, fadeHeight: 0 },
      0,
    );
    const motion = captionInsetMotion({
      firstPlacement: !insetPlaced,
      reducedMotion: reducedMotion.matches,
    });
    if (motion === "jump") player().jumpCaptionInset(inset);
    else player().captionInset = inset;
    insetPlaced = true;
  };
  const controls = new ControlsVisibility(scheduler, (visible) => {
    view.showControls(visible);
    placeCaptions(visible);
  });
  const showTime = () => view.showTime(player().currentTime, player().duration);
  const seek = (seconds: number) => {
    player().currentTime = seconds;
    showTime();
  };
  const play = () => {
    // Within the gesture, also when the music starts only once the pictures are loaded.
    music.unlock();
    player().play();
  };
  const start = () => {
    music.unlock();
    if (hooks.start === undefined) player().play();
    else hooks.start(() => player().play());
  };

  const perform = (action: PageAction) => {
    switch (action) {
      case "toggle-play":
        return player().paused ? play() : player().pause();
      case "seek-back":
        return seek(seekBy(player().currentTime, -SEEK_STEP_SECONDS, player().duration));
      case "seek-forward":
        return seek(seekBy(player().currentTime, SEEK_STEP_SECONDS, player().duration));
      case "toggle-mute":
        music.muted = !music.muted;
        return view.showMuted(music.muted);
      case "toggle-fullscreen":
        return toggleFullscreen(view.root);
      case CLOSE_ACTION:
        // Esc in full screen only leaves it, as in the browsers that handle the key themselves.
        return document.fullscreenElement === null ? hooks.close?.() : exitFullscreen();
    }
  };
  const closeByButton = () => {
    if (isFullscreen(view.root)) exitFullscreen();
    hooks.close?.();
  };

  const attach = (shownPlayer: BrowserPlayer, signal: AbortSignal) =>
    attachPlayerEvents(shownPlayer, signal, {
      view,
      controls,
      hooks,
      placeCaptions,
      showTime,
      slideAt: () => slideIndexAt(pictureStarts, shownPlayer.currentTime),
      setPlayRefused: (refused) => {
        playRefused = refused;
      },
    });

  view.bigPlay.addEventListener("click", start);
  view.playAgain.addEventListener("click", start);
  view.togglePlay.addEventListener("click", () => perform("toggle-play"));
  view.toggleMute?.addEventListener("click", () => perform("toggle-mute"));
  view.fullScreen?.addEventListener("click", () => perform("toggle-fullscreen"));
  view.close?.addEventListener("click", closeByButton);
  view.close?.addEventListener("keydown", (event) => {
    // The page's Space shortcut would keep the browser from pressing the button.
    if (event.key === SPACE_KEY) event.stopPropagation();
  });
  view.close?.addEventListener("focus", () => {
    if (view.close?.matches(KEYBOARD_FOCUS) === true) controls.hold(true);
  });
  view.close?.addEventListener("blur", () => controls.hold(false));
  const tap = tapReveal(controls);
  view.stage.addEventListener("click", tap.onclick);
  wireTimeline(view.track, player, seek);
  const keyContext = {
    get state() {
      return view.state;
    },
    withMusic: view.toggleMute !== null,
    withFullScreen: view.fullScreen !== null,
    withClose: view.close !== null,
  };
  view.track.addEventListener("keydown", (event) => {
    const action = timelineKeyAction(event);
    if (action === null) return;
    // The slider handles its own arrows; the page's shortcut must not seek a second time.
    event.preventDefault();
    event.stopPropagation();
    controls.reveal();
    perform(action);
  });
  view.root.addEventListener("pointerdown", tap.onpointerdown, listening);
  view.root.addEventListener("pointermove", tap.onpointermove, listening);
  view.root.addEventListener(
    "keydown",
    (event) => {
      const action = pageKeyAction(event, keyContext);
      if (action === null) return;
      event.preventDefault();
      controls.reveal();
      perform(action);
    },
    listening,
  );
  onSizeChange(view.stage, () => placeCaptions(controls.visible), pageListeners.signal);
  view.showMuted(music.muted);

  const takeDown = () => {
    if (shown === null) return;
    shown.detach.abort();
    shown.player.destroy();
    shown = null;
  };

  return {
    show(page, from = { atSeconds: 0, play: false }) {
      takeDown();
      pictureStarts = slideBoundaries(page.slideshow).starts;
      const created = createBrowserPlayer(view.stage, page.slideshow, {
        startDecodeWorker,
        mainThreadDecodeFallback: true,
        openPicture: page.openPicture,
        ...(page.readVideo === undefined ? {} : { readVideo: page.readVideo }),
        musicOutput: music,
        ...(decodeClipSound === undefined ? {} : { decodeClipSound }),
      });
      const detach = new AbortController();
      shown = { player: created, detach };
      attach(created, detach.signal);
      insetPlaced = false;
      if (from.atSeconds > 0) created.currentTime = from.atSeconds;
      showTime();
      if (from.play) created.play();
    },
    updateUpcoming: (page) => player().updateUpcoming(page.slideshow),
    get paused() {
      return player().paused;
    },
    get ended() {
      return player().ended;
    },
    get currentTime() {
      return player().currentTime;
    },
    get duration() {
      return player().duration;
    },
    get pictureStarts() {
      return pictureStarts;
    },
    get volume() {
      return music.volume;
    },
    set volume(volume) {
      music.volume = volume;
    },
    get playRefused() {
      return playRefused;
    },
    play,
    pause: () => player().pause(),
    seek,
    dispose() {
      pageListeners.abort();
      takeDown();
    },
  };
}
