import type { Size } from "./ken-burns";
import { PictureBuffer } from "./picture-buffer";
import type { LiveFrame, PictureLoader, SlideRenderer } from "./ports";
import { renderFrame, type RenderFrameContext } from "./render-frame";
import { isGroundSlide, type Slideshow } from "./slideshow";
import type { SlideAtTime, TimelineFrame } from "./timeline";

/** The clip frames of the video slides: placed at the show time before each draw. */
export interface LiveSlideFrames {
  place(timeMs: number): void;
  isReady(timeMs: number): boolean;
  whenReady(timeMs: number): Promise<void>;
  frameAt(index: number): LiveFrame | undefined;
}

/** Spreads the work for the next pictures over the frames before they come on screen. */
export class FramePictures<Picture extends Size> {
  #slideshow: Slideshow;
  readonly #currentFrame: () => TimelineFrame;
  readonly #context: () => RenderFrameContext;
  readonly #renderer: SlideRenderer<Picture>;
  readonly #buffer: PictureBuffer<Picture>;
  readonly #live: LiveSlideFrames | null;

  constructor(
    slideshow: Slideshow,
    currentFrame: () => TimelineFrame,
    context: () => RenderFrameContext,
    loader: PictureLoader<Picture>,
    renderer: SlideRenderer<Picture>,
    picturesAhead?: number,
    live: LiveSlideFrames | null = null,
  ) {
    this.#slideshow = slideshow;
    this.#currentFrame = currentFrame;
    this.#context = context;
    this.#renderer = renderer;
    this.#live = live;
    this.#buffer = new PictureBuffer(
      slideshow.slides.map((slide) => {
        if (isGroundSlide(slide)) {
          return [];
        }
        return slide.partner === undefined
          ? [slide.image.src]
          : [slide.image.src, slide.partner.image.src];
      }),
      loader,
      renderer,
      picturesAhead,
    );
  }

  /** True once every picture on screen is loaded. */
  areOnScreenLoaded(): boolean {
    return this.#onScreen().every((slide) => this.#buffer.get(slide.index) !== undefined);
  }

  /** True once the pictures on screen are loaded and the clips on screen can play on. */
  isOnScreenPlayable(): boolean {
    return (
      this.areOnScreenLoaded() && (this.#live?.isReady(this.#currentFrame().showTimeMs) ?? true)
    );
  }

  /** Loads the pictures on screen and the next ones; resolves once those on screen are loaded. */
  loadAroundScreen(): Promise<void> {
    return this.#buffer.keep(this.#onScreen().map((slide) => slide.index));
  }

  /** Like `loadAroundScreen`, and also waits for the clips on screen to be able to play. */
  async loadAndAwaitClips(): Promise<void> {
    await this.loadAroundScreen();
    await this.#live?.whenReady(this.#currentFrame().showTimeMs);
  }

  /** Neither callback fires once `isWanted` turned false meanwhile. */
  whenOnScreenLoaded(callbacks: {
    readonly isWanted: () => boolean;
    readonly onLoaded: () => void;
    readonly onError: (error: Error) => void;
  }): void {
    this.loadAndAwaitClips().then(
      () => {
        if (callbacks.isWanted() && this.areOnScreenLoaded()) {
          callbacks.onLoaded();
        }
      },
      (error: unknown) => {
        if (callbacks.isWanted()) {
          callbacks.onError(error instanceof Error ? error : new Error(String(error)));
        }
      },
    );
  }

  /** Draws the current frame; its pictures must be loaded. */
  draw(captionInset: number): void {
    this.#renderer.setCaptionInset(captionInset);
    const frame = this.#currentFrame();
    this.#live?.place(frame.showTimeMs);
    this.#renderer.render(
      renderFrame(
        frame,
        this.#slideshow,
        this.#context(),
        (index) => this.#buffer.get(index),
        (index) => this.#live?.frameAt(index),
      ),
    );
  }

  /** Hands the renderer the next step of preparing the loaded pictures after those on screen. */
  prepareUpcoming(): void {
    const onScreen = this.#onScreen().map((slide) => slide.index);
    for (const { index, pictures } of this.#buffer.loadedAfter(onScreen)) {
      const slide = this.#slideshow.slides[index];
      if (slide === undefined) {
        continue;
      }
      if (isGroundSlide(slide)) {
        this.#renderer.prepare({ ground: slide.ground, card: slide.card });
        continue;
      }
      const [picture, partnerPicture] = pictures;
      if (picture !== undefined) {
        this.#renderer.prepare({
          picture,
          ...(slide.caption === undefined ? {} : { caption: slide.caption }),
          ...(slide.card === undefined ? {} : { card: slide.card }),
        });
      }
      if (partnerPicture !== undefined) {
        this.#renderer.prepare({ picture: partnerPicture });
      }
    }
  }

  /** Takes the slides from `fromIndex` on; they must show the same pictures, which stay loaded. */
  replaceUpcoming(slideshow: Slideshow, fromIndex: number): void {
    const replaced = this.#slideshow.slides.slice(fromIndex);
    this.#slideshow = {
      ...this.#slideshow,
      slides: [...this.#slideshow.slides.slice(0, fromIndex), ...slideshow.slides.slice(fromIndex)],
    };
    const shown = new Set(this.#slideshow.slides.map((slide) => slide.card));
    for (const { card } of replaced) {
      if (card !== undefined && !shown.has(card)) {
        this.#renderer.forgetCard(card);
      }
    }
  }

  clear(): void {
    this.#buffer.clear();
  }

  #onScreen(): readonly SlideAtTime[] {
    const frame = this.#currentFrame();
    return frame.kind === "slide" ? [frame.slide] : [frame.from, frame.to];
  }
}
