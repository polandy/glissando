import type { PlaylistView } from "./playlist-view";

/** A gap over a third of the slideshow turns the notice into a warning. */
const WARNING_GAP_DIVISOR = 3;

export const MUSIC_ENDS_EARLY_NOTICE = "music-ends-early";
export const FITTED_NOTICE = "fitted";
export const REPEATS_NOTICE = "repeats";
export const FADES_OUT_NOTICE = "fades-out";

/** What the picture-length section's one line says about how the music meets the pictures. */
export type PictureLengthNotice =
  | {
      readonly kind: typeof MUSIC_ENDS_EARLY_NOTICE;
      readonly overMs: number;
      readonly tone: NoticeTone;
    }
  | { readonly kind: typeof FITTED_NOTICE; readonly shareMs: number }
  | { readonly kind: typeof REPEATS_NOTICE; readonly slideshowMs: number }
  | { readonly kind: typeof FADES_OUT_NOTICE; readonly slideshowMs: number }
  | { readonly kind: "ends-with-music"; readonly slideshowMs: number };

export type NoticeTone = "neutral" | "warning";

/** The parts of the playlist view the notice depends on. */
export type NoticeInput = Pick<
  PlaylistView,
  "slideshowMs" | "playlistMs" | "repeatMusic" | "fittedShareMs" | "overMs"
>;

/** Warning only above a third of the slideshow; the app handles a smaller gap calmly. */
function toneOfGap(overMs: number, slideshowMs: number): NoticeTone {
  return overMs * WARNING_GAP_DIVISOR > slideshowMs ? "warning" : "neutral";
}

export function pictureLengthNotice(input: NoticeInput): PictureLengthNotice {
  const { slideshowMs, playlistMs, repeatMusic, fittedShareMs, overMs } = input;
  if (repeatMusic) {
    return { kind: REPEATS_NOTICE, slideshowMs };
  }
  if (overMs !== undefined) {
    return { kind: MUSIC_ENDS_EARLY_NOTICE, overMs, tone: toneOfGap(overMs, slideshowMs) };
  }
  if (fittedShareMs !== undefined) {
    return { kind: FITTED_NOTICE, shareMs: fittedShareMs };
  }
  if (slideshowMs < playlistMs) {
    return { kind: FADES_OUT_NOTICE, slideshowMs };
  }
  return { kind: "ends-with-music", slideshowMs };
}
