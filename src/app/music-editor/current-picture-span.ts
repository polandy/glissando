import type { MusicEditorView } from "./music-editor-view";

/** A run of track time one picture shows for. */
export interface PictureSpan {
  readonly startMs: number;
  readonly endMs: number;
}

/** Where the pictures stop playing against `music`'s track: the slideshow's end, at most the track's. */
export function pictureRunEndMs(music: MusicEditorView): number {
  return Math.min(music.durationMs, music.startMs + music.slideshowMs - music.atMs);
}

/** Between the slide changes around `positionMs`, clipped to the run (ADR-0023); null outside. */
export function currentPictureSpan(music: MusicEditorView, positionMs: number): PictureSpan | null {
  const runEndMs = pictureRunEndMs(music);
  if (!music.reached || positionMs < music.startMs || positionMs > runEndMs) {
    return null;
  }
  let startMs = music.startMs;
  let endMs = runEndMs;
  for (const change of music.slideChanges) {
    if (change.atMs <= positionMs) {
      startMs = change.atMs;
    } else {
      endMs = change.atMs;
      break;
    }
  }
  return { startMs, endMs };
}
