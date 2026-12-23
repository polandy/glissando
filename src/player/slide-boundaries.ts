import { MILLISECONDS_PER_SECOND, type Slideshow } from "./slideshow";

/** Within this many seconds of a slide's start, "previous" goes to the slide before. */
const RESTART_SLIDE_AFTER_SECONDS = 1;

/** Where each slide starts on the slideshow's time line, in seconds. */
export interface SlideBoundaries {
  readonly starts: readonly number[];
  readonly duration: number;
}

export function slideBoundaries(slideshow: Pick<Slideshow, "slides">): SlideBoundaries {
  const starts: number[] = [];
  let elapsedMs = 0;
  for (const slide of slideshow.slides) {
    starts.push(elapsedMs / MILLISECONDS_PER_SECOND);
    elapsedMs += slide.durationMs;
  }
  return { starts, duration: elapsedMs / MILLISECONDS_PER_SECOND };
}

/** The slide on screen at `seconds`, clamped to the first and last. */
export function slideIndexAt(starts: readonly number[], seconds: number): number {
  return Math.max(
    0,
    starts.findLastIndex((start) => start <= seconds),
  );
}

export function nextSlideStart(boundaries: SlideBoundaries, seconds: number): number | null {
  return boundaries.starts[slideIndexAt(boundaries.starts, seconds) + 1] ?? null;
}

/** Like a music player: back to the current slide's start, or the one before near its start. */
export function previousSlideStart(boundaries: SlideBoundaries, seconds: number): number {
  const index = slideIndexAt(boundaries.starts, seconds);
  const currentStart = boundaries.starts[index] ?? 0;
  if (seconds - currentStart > RESTART_SLIDE_AFTER_SECONDS) {
    return currentStart;
  }
  return boundaries.starts[Math.max(0, index - 1)] ?? 0;
}
