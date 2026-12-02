import { moodPictureTimesValueText } from "../../mood/mood-picture-times-value";
import type { SlideshowMood } from "../../../library/slideshow-mood";
import type { Translator } from "../../i18n/translator";

/** The mood's display name, or Custom's (MOOD.md). */
export function moodName(t: Translator["t"], mood: SlideshowMood | undefined): string {
  if (mood === undefined) {
    return t("mood.custom");
  }
  return mood === "calm" ? t("mood.calm") : t("mood.lively");
}

/** The one short phrase under a mood's name on the Mood tile and the Mood sheet's choices. */
export function moodSubtitle(t: Translator["t"], mood: SlideshowMood | undefined): string {
  if (mood === undefined) {
    return t("mood.customSubtitle");
  }
  return mood === "calm" ? t("mood.calmSubtitle") : t("mood.livelySubtitle");
}

/** "~6.3 s · 8 beats" with a tempo, "~7 s" without; the automatic text while Custom (MOOD.md). */
export function moodPictureTimesText(
  translator: Pick<Translator, "t" | "formatSeconds">,
  mood: SlideshowMood | undefined,
  beatsPerMinute: number | undefined,
): string {
  const { t } = translator;
  if (mood === undefined) {
    return t("slideshow.automatic");
  }
  return moodPictureTimesValueText(translator, mood, beatsPerMinute);
}

/** "Ken Burns" under a mood: "Gentle" (calm) or "Strong" (lively); automatic while Custom. */
export function moodKenBurnsText(t: Translator["t"], mood: SlideshowMood | undefined): string {
  if (mood === undefined) {
    return t("slideshow.automatic");
  }
  return mood === "calm" ? t("mood.kenBurnsGentle") : t("mood.kenBurnsStrong");
}

/** "{name}, long" or "{name}, short", "standard" while Custom; not tempo-dependent. */
export function moodTransitionText(t: Translator["t"], mood: SlideshowMood | undefined): string {
  if (mood === undefined) {
    return t("mood.transitionStandard");
  }
  return mood === "calm"
    ? t("mood.transitionLong", { name: t("effect.crossfade") })
    : t("mood.transitionShort", { name: t("mood.transitionMixedName") });
}
