import { picturesFillMs } from "../../../compose/filled-length";
import { moodTempo, slideshowTargetSecondsPerPicture } from "../../../compose/mood-settings";
import { playlistMs, type SongBeats } from "../../../compose/playlist";
import {
  DEFAULT_WEIGHT,
  MIN_SLIDE_DURATION_MS,
  ownTotalMs,
} from "../../../compose/slide-durations-ms";
import { slideUnits, timedUnit } from "../../../compose/slide-units";
import { slideshowTransition } from "../../../compose/picture-transition";
import type { SlideshowMotion } from "../../../library/slideshow-motion";
import type { SlideshowMood } from "../../../library/slideshow-mood";
import type { StoredSlideshow } from "../../../library/stored-slideshow";
import { MILLISECONDS_PER_SECOND } from "../../../player";
import type { Translator } from "../../i18n/translator";

const MOTION_NAME_KEYS = {
  gentle: "mood.kenBurnsGentle",
  strong: "mood.kenBurnsStrong",
  none: "mood.motionNone",
} as const satisfies Record<SlideshowMotion, string>;

/** A motion's name; `undefined` is automatic. */
export function motionName(t: Translator["t"], motion: SlideshowMotion | undefined): string {
  return t(motion === undefined ? "mood.motionAutomatic" : MOTION_NAME_KEYS[motion]);
}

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

/** "{name}, long" or "{name}, short": the Transitions row under a mood. */
export function moodTransitionText(t: Translator["t"], mood: SlideshowMood): string {
  return mood === "calm"
    ? t("mood.transitionLong", { name: t("effect.crossfade") })
    : t("mood.transitionShort", { name: t("mood.transitionMixedName") });
}

export interface MoodSentenceInput {
  readonly stored: StoredSlideshow;
  /** The shown mood, which stands in for the stored one. */
  readonly mood: SlideshowMood | undefined;
  readonly beats: SongBeats;
  /** The automatic lengths under energy pacing; `null` while the switch is off or unmeasured. */
  readonly energyRange: { readonly minMs: number; readonly maxMs: number } | null;
}

/** What the viewer sees, in the Mood sheet's words: pace, style and, with a tempo, the beat. */
export function moodSentence(
  translator: Pick<Translator, "t" | "formatSeconds">,
  input: MoodSentenceInput,
): string {
  const { t } = translator;
  const parts = [paceText(translator, input), styleText(t, input.stored, input.mood)];
  if (moodTempo(input.stored, input.beats) !== undefined) {
    parts.push(t("mood.onTheBeat"));
  }
  return parts.join(" ");
}

function paceText(
  { t, formatSeconds }: Pick<Translator, "t" | "formatSeconds">,
  { stored, mood, beats, energyRange }: MoodSentenceInput,
): string {
  const format = (ms: number): string => formatSeconds(ms / MILLISECONDS_PER_SECOND);
  if (energyRange !== null && energyRange.maxMs > energyRange.minMs) {
    return t("mood.paceEnergy", {
      from: format(energyRange.minMs),
      to: format(energyRange.maxMs),
    });
  }
  const { perPictureMs, filled } = picturePace(stored, mood, beats);
  const fills = filled && mood === undefined && stored.pictureLength === undefined;
  // An empty range is 0 at both ends: no slide is automatic.
  const oneLengthMs = energyRange !== null && energyRange.maxMs > 0 ? energyRange.minMs : null;
  return t(fills ? "mood.paceFill" : "mood.pacePlain", {
    seconds: format(oneLengthMs ?? perPictureMs),
  });
}

/** How long a single automatic picture shows, as `composeSlideshow` shares it out. */
export function picturePace(
  stored: StoredSlideshow,
  mood: SlideshowMood | undefined,
  beats: SongBeats,
): { perPictureMs: number; filled: boolean } {
  const shown = { ...stored };
  delete shown.mood;
  if (mood !== undefined) {
    shown.mood = mood;
  }
  const units = slideUnits(stored.pictures, stored.portraitPictures).map((unit) =>
    timedUnit(stored.pictures, unit),
  );
  const target = slideshowTargetSecondsPerPicture(shown, beats);
  const filledMs = picturesFillMs(playlistMs(stored), units, target, stored.repeatMusic);
  const weight = units
    .filter((unit) => unit.durationMs === undefined)
    .reduce((sum, unit) => sum + (unit.weight ?? DEFAULT_WEIGHT), 0);
  if (filledMs === undefined || weight === 0) {
    const seconds = target ?? stored.secondsPerPicture;
    return { perPictureMs: seconds * MILLISECONDS_PER_SECOND, filled: false };
  }
  const shareMs = (filledMs - ownTotalMs(units)) / weight;
  return { perPictureMs: Math.max(MIN_SLIDE_DURATION_MS, shareMs), filled: true };
}

function styleText(
  t: Translator["t"],
  stored: StoredSlideshow,
  mood: SlideshowMood | undefined,
): string {
  if (mood === undefined) {
    return t("mood.styleNone", {
      transition: t(`effect.${slideshowTransition(stored)}`),
      motion: motionName(t, stored.motion),
    });
  }
  return mood === "calm" ? t("mood.styleCalm") : t("mood.styleLively");
}
