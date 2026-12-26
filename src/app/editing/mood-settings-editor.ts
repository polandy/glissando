import { MOOD_PROFILES } from "../../compose/mood-settings";
import { slideshowTransition } from "../../compose/picture-transition";
import type { SlideshowTransition } from "../../library/own-timing";
import { setSlideshowTransition } from "../../library/slideshow-edits";
import { leaveMood, setSlideshowMood } from "../../library/slideshow-edits-mood";
import { OWN_SECONDS_PICTURE_LENGTH, type PictureLength } from "../../library/picture-length";
import {
  setOwnSecondsPerPicture,
  setPictureLength,
  setSlideshowMotion,
} from "../../library/slideshow-edits-timing";
import type { SlideshowMotion } from "../../library/slideshow-motion";
import type { SlideshowMood } from "../../library/slideshow-mood";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import { offerMoodLeftUndo } from "./mood-left-undo";
import { MOOD_SETTING, TRANSITION_SETTING, type ResetUndo } from "./reset-undo";

/** What `MoodSettingsEditor` needs from the screen to word its undo toasts. */
export interface MoodSettingsPorts {
  /** The undo toast's text after the slideshow's mood went back to Custom ("Back to Custom"). */
  readonly moodResetText: () => string;
  /** The undo toast's text after `leave` left the mood ("Set them yourself", ADR-0045). */
  readonly moodNowCustomText: () => string;
  /** The undo toast's text after a transition or motion choice switched `mood` off. */
  readonly moodLeftKeepsRestText: (mood: SlideshowMood) => string;
  /** The undo toast's text after transition and motion went back to automatic. */
  readonly moodStyleResetText: () => string;
}

/** The mood (ADR-0045) and the transition and motion the Mood sheet stores. */
export class MoodSettingsEditor {
  readonly #ports: MoodSettingsPorts;
  readonly #reset: ResetUndo;
  readonly #current: () => StoredSlideshow;
  readonly #apply: (slideshow: StoredSlideshow) => void;

  constructor(
    ports: MoodSettingsPorts,
    reset: ResetUndo,
    current: () => StoredSlideshow,
    apply: (slideshow: StoredSlideshow) => void,
  ) {
    this.#ports = ports;
    this.#reset = reset;
    this.#current = current;
    this.#apply = apply;
  }

  /** The slideshow's mood from now on; `undefined` is Custom. */
  set(mood: SlideshowMood | undefined): void {
    this.#reset.supersede(this.#current().id, MOOD_SETTING);
    this.#reset.supersede(this.#current().id, TRANSITION_SETTING);
    this.#apply(setSlideshowMood(this.#current(), mood));
  }

  /** Returns the mood to Custom without asking; the toast's undo brings it back. */
  reset(): void {
    const slideshow = this.#current();
    const previous = slideshow.mood;
    if (previous === undefined) {
      return;
    }
    this.#apply(setSlideshowMood(slideshow, undefined));
    this.#reset.offer(slideshow.id, MOOD_SETTING, this.#ports.moodResetText(), () =>
      this.set(previous),
    );
  }

  /** Stores nothing for the transition already in force; a mood is left, with an undo. */
  setTransition(transition: SlideshowTransition): void {
    const { mood } = this.#current();
    const inForce =
      mood === undefined ? slideshowTransition(this.#current()) : MOOD_PROFILES[mood].transition;
    if (transition !== inForce) {
      this.#choose((slideshow) => setSlideshowTransition(slideshow, transition));
    }
  }

  /** `undefined` is automatic; otherwise like `setTransition`. */
  setMotion(motion: SlideshowMotion | undefined): void {
    const { mood, motion: stored } = this.#current();
    const inForce = mood === undefined ? stored : MOOD_PROFILES[mood].motion;
    if (motion !== inForce) {
      this.#choose((slideshow) => setSlideshowMotion(slideshow, motion));
    }
  }

  /** The slider's release: own seconds, also with music; a mood is left, with an undo. */
  setSeconds(seconds: number): void {
    this.#choose((slideshow) => setOwnSecondsPerPicture(slideshow, seconds));
  }

  /** `undefined` fills the music; a mood plays its own seconds, so only that leaves it. */
  setPictureLength(length: PictureLength | undefined): void {
    const { mood, pictureLength } = this.#current();
    const inForce = mood === undefined ? pictureLength : OWN_SECONDS_PICTURE_LENGTH;
    if (length !== inForce) {
      this.#choose((slideshow) => setPictureLength(slideshow, length));
    }
  }

  /** Crossfade and automatic motion in one edit; nothing under a mood. The toast undoes. */
  resetStyle(): void {
    const slideshow = this.#current();
    const { mood, transition, motion } = slideshow;
    if (mood !== undefined || (transition === undefined && motion === undefined)) {
      return;
    }
    this.#apply(setSlideshowMotion(setSlideshowTransition(slideshow, undefined), undefined));
    this.#reset.offer(slideshow.id, TRANSITION_SETTING, this.#ports.moodStyleResetText(), () =>
      this.#apply(setSlideshowMotion(setSlideshowTransition(this.#current(), transition), motion)),
    );
  }

  #choose(edit: (slideshow: StoredSlideshow) => StoredSlideshow): void {
    const before = this.#current();
    this.#reset.supersede(before.id, MOOD_SETTING);
    this.#reset.supersede(before.id, TRANSITION_SETTING);
    this.#apply(edit(before));
    const { mood } = before;
    if (mood !== undefined) {
      offerMoodLeftUndo(
        this.#reset,
        before,
        this.#current,
        () => this.#ports.moodLeftKeepsRestText(mood),
        this.#apply,
      );
    }
  }

  /** Writes the mood's values into the single settings, then drops it (ADR-0045); toast undoes. */
  leave(): void {
    const before = this.#current();
    if (before.mood === undefined) {
      return;
    }
    const after = leaveMood(before);
    this.#apply(after);
    offerMoodLeftUndo(
      this.#reset,
      before,
      this.#current,
      this.#ports.moodNowCustomText,
      this.#apply,
    );
  }
}
