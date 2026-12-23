import type { Card, TransitionEffect } from "./slideshow";
import type { KenBurnsAt, Size } from "./ken-burns";
import type { SlideshowLook } from "./looks/slideshow-look";

/** Carries the timing so renderers never recompute it or read the wall clock (ADR-0032). */
export interface CardVisual {
  readonly card: Card;
  readonly textOpacity: number;
  readonly driftEm: number;
  readonly veilAmount: number;
  readonly slideTimeMs: number;
  readonly reducedMotion: boolean;
}

/** WebGL uploads it; the DOM fallback shows it when it is an `HTMLVideoElement` (ADR-0035). */
export type LiveFrame = TexImageSource;

/** The poster still sets the layout and blurred fill while `live` draws over it. */
export interface PictureSlideLayer<Picture> {
  readonly kind: "picture";
  readonly picture: Picture;
  readonly motion: KenBurnsAt;
  readonly partner?: { readonly picture: Picture; readonly motion: KenBurnsAt };
  readonly live?: LiveFrame;
  /** `"cover"` turns the blurred fill off; absent: whole picture over a fill if needed. */
  readonly fit?: "cover";
  readonly caption?: string;
  readonly captionOpacity?: number;
  readonly card?: CardVisual;
}

/** A ground slide: a solid colour behind its card (ADR-0032); always carries a card. */
export interface GroundSlideLayer {
  readonly kind: "ground";
  /** `#RRGGBB`. */
  readonly ground: string;
  readonly card: CardVisual;
}

export type SlideLayer<Picture> = PictureSlideLayer<Picture> | GroundSlideLayer;

/** A pair prepares each picture on its own call. */
export type PreparedSlide<Picture> =
  | { readonly picture: Picture; readonly caption?: string; readonly card?: Card }
  | { readonly ground: string; readonly card: Card };

export type RenderFrame<Picture> =
  | {
      readonly kind: "slide";
      readonly slide: SlideLayer<Picture>;
      /** 0 clear .. 1 black, mixed over the whole frame at the show's end (ADR-0032). */
      readonly endFade: number;
      /** The show's colour grade, graded onto every picture and video layer (ADR-0044). */
      readonly look: SlideshowLook;
    }
  | {
      readonly kind: "transition";
      readonly effect: TransitionEffect;
      /** Eased, 0..1. */
      readonly progress: number;
      readonly from: SlideLayer<Picture>;
      readonly to: SlideLayer<Picture>;
      readonly endFade: number;
      /** The show's colour grade, graded onto every picture and video layer (ADR-0044). */
      readonly look: SlideshowLook;
    };

/** Draws frames into its viewport; WebGL2 or the DOM fallback. */
export interface SlideRenderer<Picture extends Size> {
  render(frame: RenderFrame<Picture>): void;
  /** Bounded work, e.g. one texture slice, so no single frame pays for all of it. */
  prepare(slide: PreparedSlide<Picture>): void;
  /** Lifts every caption by `cssPixels` from the bottom, e.g. above the player's controls. */
  setCaptionInset(cssPixels: number): void;
  /** The picture will not be drawn again; free what the renderer holds for it. */
  forget(picture: Picture): void;
  /** No slide shows the card any more; free what the renderer holds for it. */
  forgetCard(card: Card): void;
  dispose(): void;
}

export interface PictureLoader<Picture extends Size> {
  /** `signal` aborts when the picture is no longer wanted; the load may then reject or still resolve, and a picture it resolves with is released. */
  load(src: string, signal: AbortSignal): Promise<Picture>;
  release(picture: Picture): void;
  /** No picture will be loaded again; free what the loader holds, e.g. its worker. */
  dispose(): void;
}

/** Milliseconds on a monotonic clock. */
export interface Clock {
  now(): number;
}

export interface FrameScheduler {
  request(callback: () => void): number;
  cancel(handle: number): void;
}

export interface MusicPlayback {
  /** Plays from `atSeconds`; rejects when the browser refuses playback. */
  play(atSeconds: number): Promise<void>;
  /** From 0 (silent) to 1 (as recorded). */
  setVolume(volume: number): void;
  /** Null while paused, seeking or stalled. */
  playingSeconds(): number | null;
  /** Moves the music to `atSeconds` without restarting it. */
  seek(atSeconds: number): void;
  pause(): void;
  dispose(): void;
}

/** The browser refused to play the music, e.g. without a user gesture. */
export class MusicPlaybackError extends Error {
  constructor(cause: unknown) {
    super("the browser refused to play the music", { cause });
    this.name = "MusicPlaybackError";
  }
}

/** The slide clock leads and the clip follows; times are ms of the clip (ADR-0035). */
export interface VideoPlayback {
  /** Moves to `clipMs` and holds there; `frame` is null until a frame at that time is ready. */
  seek(clipMs: number): void;
  /** Plays from `clipMs`; rejects with `VideoPlaybackError` when the browser refuses. */
  play(clipMs: number): Promise<void>;
  /** While playing, seeks to `clipMs` only once the clip drifted from it by more than a threshold. */
  follow(clipMs: number): void;
  pause(): void;
  /** From 0 (silent) to 1 (as recorded). */
  setVolume(volume: number): void;
  /** The newest frame, or null while there is none to draw; a stalled clip keeps its last one. */
  frame(): LiveFrame | null;
  /** True once the clip can play on from where it is without stalling. */
  isReady(): boolean;
  /** Calls `listener` whenever a frame became ready, so a paused show can draw it. */
  onFrameReady(listener: () => void): void;
  /** Calls `listener` when the clip cannot load, e.g. its bytes are missing or not playable. */
  onFailure(listener: (error: Error) => void): void;
  dispose(): void;
}

/** The browser refused to play a video slide's clip, e.g. its sound without a user gesture. */
export class VideoPlaybackError extends Error {
  constructor(cause: unknown) {
    super("the browser refused to play the video", { cause });
    this.name = "VideoPlaybackError";
  }
}

/** For the video export: exact frames instead of following real time. */
export interface VideoFrameSource {
  /** The clip's frame at `clipMs`; valid until the next call or `dispose`. */
  frameAt(clipMs: number): Promise<LiveFrame>;
  dispose(): void;
}

export interface PlayerDependencies<Picture extends Size> {
  readonly renderer: SlideRenderer<Picture>;
  readonly pictures: PictureLoader<Picture>;
  readonly clock: Clock;
  readonly frames: FrameScheduler;
  /** Opens one playback per track of the slideshow's music. */
  readonly openMusic?: (src: string) => MusicPlayback;
  /** `endMs` clamps the decoded sound to the clip's file time. */
  readonly openVideo?: (src: string, volume: number, endMs: number) => VideoPlayback;
  /** `renderAt` takes a video slide's frames from here, never from `openVideo`. */
  readonly openVideoFrames?: (src: string) => VideoFrameSource;
  /** Slides loaded beyond the last one on screen; `DEFAULT_PICTURES_AHEAD` without it. */
  readonly picturesAhead?: number;
  /** Read fresh for each frame; a card's drift and fades shorten under it (ADR-0032). Absent: false. */
  readonly reducedMotion?: () => boolean;
}
