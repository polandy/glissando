import type { SlideshowDetails } from "../view-models";
import type { Translator } from "../../i18n/translator";
import { moodTransitionText } from "./mood-text";

/** The Fine settings' Transitions row (ADR-0048), from a mood or the slideshow's settings. */
export interface MoodTransitionValue {
  readonly transitionValue: string;
  readonly transitionRowSummary: readonly string[];
}

/** A mood's own text with "by mood" (ADR-0045), else the slideshow's transition. */
export function moodTransitionValue(
  t: Translator["t"],
  slideshow: Pick<SlideshowDetails, "mood" | "transition">,
  transitionSummary: readonly string[],
): MoodTransitionValue {
  if (slideshow.mood === undefined) {
    return {
      transitionValue: t(`effect.${slideshow.transition}`),
      transitionRowSummary: transitionSummary,
    };
  }
  return {
    transitionValue: moodTransitionText(t, slideshow.mood),
    transitionRowSummary: [t("mood.byMood")],
  };
}
