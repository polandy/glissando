import type { MusicBeats } from "../beats";
import { EVEN_PICTURE_CHANGES } from "../library/own-music";
import type { StoredMusic } from "../library/stored-slideshow";
import { musicExcerpt } from "./music-excerpt";

/** Beats strictly inside, in excerpt ms; absent without a clear beat or even changes (ADR-0021). */
export function excerptBeatsMs(
  music: StoredMusic,
  beats: MusicBeats,
): readonly number[] | undefined {
  if (beats.kind === "none" || music.pictureChanges === EVEN_PICTURE_CHANGES) {
    return undefined;
  }
  const { startMs, endMs } = musicExcerpt(music);
  return beats.beatsMs
    .filter((beatMs) => beatMs > startMs && beatMs < endMs)
    .map((beatMs) => beatMs - startMs);
}
