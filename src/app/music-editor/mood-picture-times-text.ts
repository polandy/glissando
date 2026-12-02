import { moodPictureTimesValueText } from "../mood/mood-picture-times-value";
import type { SlideshowMood } from "../../library/slideshow-mood";
import type { Translator } from "../i18n/translator";

/** The picture-length row under a mood (MOOD.md), shared with the slideshow screen's text. */
export function moodPictureTimesRowText(
  translator: Pick<Translator, "t" | "formatSeconds">,
  mood: SlideshowMood,
  beatsPerMinute: number | undefined,
): string {
  const { t } = translator;
  const name = t(mood === "calm" ? "mood.calm" : "mood.lively");
  const value = moodPictureTimesValueText(translator, mood, beatsPerMinute);
  return t("music.pictureTimesByMood", { name, value });
}
