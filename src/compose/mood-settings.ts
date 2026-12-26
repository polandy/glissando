import { EVEN_PICTURE_CHANGES } from "../library/own-music";
import {
  ALTERNATE_TRANSITION,
  DEFAULT_SLIDESHOW_TRANSITION,
  type SlideshowTransition,
} from "../library/own-timing";
import type { SlideshowMood } from "../library/slideshow-mood";
import type { SlideshowMotion } from "../library/slideshow-motion";
import {
  MAX_SECONDS_PER_PICTURE,
  MIN_SECONDS_PER_PICTURE,
  type StoredSlideshow,
} from "../library/stored-slideshow";
import { targetSecondsPerPicture } from "./filled-length";
import type { Playlist, SongBeats } from "./playlist";

export interface MoodProfile {
  /** Seconds per picture without a tempo, and what the beat step rounds towards with one. */
  readonly targetSeconds: number;
  /** How many beats one step of the picture length spans; 4 is a phrase. */
  readonly beatStep: number;
  readonly transition: SlideshowTransition;
  /** Share of the slide's length, in place of `TRANSITION_SHARE_OF_SLIDE`. */
  readonly transitionShare: number;
  /** In whole ms, in place of `MAX_TRANSITION_DURATION_MS`. */
  readonly maxTransitionMs: number;
  /** Its strength is in `KEN_BURNS_STRENGTHS`. */
  readonly motion: SlideshowMotion;
}

export const MOOD_PROFILES: Readonly<Record<SlideshowMood, MoodProfile>> = {
  calm: {
    targetSeconds: 7,
    beatStep: 4,
    transition: DEFAULT_SLIDESHOW_TRANSITION,
    transitionShare: 0.45,
    maxTransitionMs: 1600,
    motion: "gentle",
  },
  lively: {
    targetSeconds: 3,
    beatStep: 2,
    transition: ALTERNATE_TRANSITION,
    transitionShare: 0.15,
    maxTransitionMs: 500,
    motion: "strong",
  },
};

/** A mood's profile resolved against a tempo: the seconds per picture, the rest unchanged. */
export interface MoodSettings extends MoodProfile {
  readonly secondsPerPicture: number;
}

const SECONDS_PER_MINUTE = 60;

/** Rounded to whole beat steps towards the target, clamped; without a tempo, the target as is. */
export function moodSettings(
  mood: SlideshowMood,
  beatsPerMinute: number | undefined,
): MoodSettings {
  const profile = MOOD_PROFILES[mood];
  if (beatsPerMinute === undefined) {
    return { ...profile, secondsPerPicture: profile.targetSeconds };
  }
  const stepSeconds = (profile.beatStep * SECONDS_PER_MINUTE) / beatsPerMinute;
  const steps = Math.max(1, Math.round(profile.targetSeconds / stepSeconds));
  const secondsPerPicture = clamp(
    steps * stepSeconds,
    MIN_SECONDS_PER_PICTURE,
    MAX_SECONDS_PER_PICTURE,
  );
  return { ...profile, secondsPerPicture };
}

/** The first song with a clear beat and no even picture changes (ADR-0045). */
export function moodTempo(playlist: Pick<Playlist, "songs">, beats: SongBeats): number | undefined {
  for (const song of playlist.songs) {
    if (song.pictureChanges === EVEN_PICTURE_CHANGES) continue;
    const songBeats = beats.get(song.id);
    if (songBeats?.kind === "beats") {
      return songBeats.beatsPerMinute;
    }
  }
  return undefined;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Same result `composeSlideshow` reaches; `NO_SONG_BEATS` gives the no-tempo estimate. */
export function slideshowTargetSecondsPerPicture(
  stored: Pick<StoredSlideshow, "pictureLength" | "secondsPerPicture" | "mood" | "songs">,
  beats: SongBeats,
): number | undefined {
  const mood =
    stored.mood === undefined ? undefined : moodSettings(stored.mood, moodTempo(stored, beats));
  return targetSecondsPerPicture(
    stored.pictureLength,
    stored.secondsPerPicture,
    mood?.secondsPerPicture,
  );
}
