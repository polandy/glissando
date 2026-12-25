import type { Translator } from "../../i18n/translator";

/** What the Music tile's value and summary (ADR-0048) are built from. */
export interface MusicTileInput {
  readonly songCount: number;
  readonly musicTitle: string | null;
  readonly musicSeconds: number | null;
  readonly durationSeconds: number;
  readonly songChosenForYou?: boolean;
  readonly songComing?: boolean;
}

/** The Music tile's value and summary (ADR-0048). */
export interface MusicTileValue {
  readonly value: string;
  readonly summary: string;
}

/** Name or song count, then "Chosen for you" or a length; without music, "None" and a next step. */
export function musicTileValue(
  t: Translator["t"],
  formatDuration: Translator["formatDuration"],
  slideshow: MusicTileInput,
): MusicTileValue {
  if (slideshow.songCount === 0) {
    const summary = slideshow.songComing === true ? "slideshow.songComing" : "slideshow.addMusic";
    return { value: t("slideshow.noMusic"), summary: t(summary) };
  }
  const value =
    slideshow.songCount > 1
      ? t("slideshow.songCount", { count: slideshow.songCount })
      : (slideshow.musicTitle ?? t("slideshow.noMusic"));
  if (slideshow.songChosenForYou === true) {
    return { value, summary: t("slideshow.songChosenForYou") };
  }
  const differingMusicSeconds =
    slideshow.musicSeconds !== null &&
    formatDuration(slideshow.musicSeconds) !== formatDuration(slideshow.durationSeconds)
      ? slideshow.musicSeconds
      : null;
  const summary =
    differingMusicSeconds === null
      ? ""
      : t("slideshow.musicLength", { duration: formatDuration(differingMusicSeconds) });
  return { value, summary };
}
