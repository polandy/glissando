import { pictureKenBurns } from "../../compose";
import type { OwnKenBurns } from "../../library/own-ken-burns";
import type { PictureFocus } from "../../library/picture-focus";
import type { SlideshowTransition, TransitionChoice } from "../../library/own-timing";
import type { PortraitPictures } from "../../library/portrait-pictures";
import {
  setPictureDuration,
  setPictureKenBurns,
  setPictureTransition,
  setPortraitPictures as setPortraitPicturesEdit,
  setSlideshowTransition,
} from "../../library/slideshow-edits";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import { offerMoodLeftUndo } from "./mood-left-undo";
import { TRANSITION_SETTING, type ResetUndo } from "./reset-undo";

/** What `PictureSettingsEditor` needs from the screen to word its undo toasts. */
export interface PictureSettingsPorts {
  /** The picture's focus as known now; the automatic motion aims at it. */
  readonly focusOf: (pictureId: string) => PictureFocus | undefined;
  readonly motionAutomaticText: () => string;
  /** The undo toast's text after a picture's chosen duration and transition were dropped together. */
  readonly timingAutomaticText: () => string;
  readonly slideshowTransitionResetText: () => string;
  /** The undo toast's text after the portrait pictures setting went back to automatic. */
  readonly portraitPicturesResetText: () => string;
  /** The undo toast's text after this edit silently left an active mood (ADR-0045 `leaveMood`). */
  readonly moodNowCustomText: () => string;
}

/** A picture's motion, duration and transition, and the default transition; drops can undo. */
export class PictureSettingsEditor {
  readonly #ports: PictureSettingsPorts;
  readonly #reset: ResetUndo;
  readonly #current: () => StoredSlideshow;
  readonly #apply: (slideshow: StoredSlideshow) => void;

  constructor(
    ports: PictureSettingsPorts,
    reset: ResetUndo,
    current: () => StoredSlideshow,
    apply: (slideshow: StoredSlideshow) => void,
  ) {
    this.#ports = ports;
    this.#reset = reset;
    this.#current = current;
    this.#apply = apply;
  }

  /** Ends a pending undo of the picture's reset, which would overwrite this newer motion. */
  setKenBurns(pictureId: string, kenBurns: OwnKenBurns): void {
    this.#reset.supersede(pictureId, "kenBurns");
    this.#apply(setPictureKenBurns(this.#current(), pictureId, kenBurns));
  }

  /** Drops the picture's chosen motion without asking; the toast's undo brings it back. */
  resetKenBurns(pictureId: string): void {
    const previous = this.#picture(pictureId).kenBurns;
    if (previous === undefined) {
      return;
    }
    this.#apply(setPictureKenBurns(this.#current(), pictureId, undefined));
    this.#offerUndo(pictureId, "kenBurns", this.#ports.motionAutomaticText(), () =>
      this.setKenBurns(pictureId, previous),
    );
  }

  /** The picture shows `durationMs` (validated) from now on, wherever it moves. */
  setDuration(pictureId: string, durationMs: number): void {
    this.#reset.supersede(pictureId, "timing");
    this.#apply(setPictureDuration(this.#current(), pictureId, durationMs));
  }

  /** The picture hands over to the next one with `transition` from now on, wherever it moves. */
  setTransition(pictureId: string, transition: TransitionChoice): void {
    this.#reset.supersede(pictureId, "timing");
    this.#apply(setPictureTransition(this.#current(), pictureId, transition));
  }

  /** Duration and transition become automatic together; one toast undoes whichever was own. */
  resetTiming(pictureId: string): void {
    const { durationMs, transition } = this.#picture(pictureId);
    if (durationMs === undefined && transition === undefined) {
      return;
    }
    const dropped = setPictureTransition(
      setPictureDuration(this.#current(), pictureId, undefined),
      pictureId,
      undefined,
    );
    this.#apply(dropped);
    this.#offerUndo(pictureId, "timing", this.#ports.timingAutomaticText(), () => {
      const restored = setPictureTransition(
        setPictureDuration(this.#current(), pictureId, durationMs),
        pictureId,
        transition,
      );
      this.#apply(restored);
    });
  }

  /** Leaves an active mood first (ADR-0045); the toast's undo restores the mood too. */
  setSlideshowTransition(transition: SlideshowTransition): void {
    this.#reset.supersede(this.#current().id, TRANSITION_SETTING);
    const before = this.#current();
    this.#apply(setSlideshowTransition(before, transition));
    offerMoodLeftUndo(
      this.#reset,
      before,
      this.#current,
      this.#ports.moodNowCustomText,
      this.#apply,
    );
  }

  /** Returns the default to crossfade without asking; the toast's undo brings it back. */
  resetSlideshowTransition(): void {
    const slideshow = this.#current();
    const previous = slideshow.transition;
    if (previous === undefined) {
      return;
    }
    this.#apply(setSlideshowTransition(slideshow, undefined));
    this.#reset.offer(
      slideshow.id,
      TRANSITION_SETTING,
      this.#ports.slideshowTransitionResetText(),
      () => this.setSlideshowTransition(previous),
    );
  }

  /** How portrait pictures lay out from now on (ADR-0028). */
  setPortraitPictures(portraitPictures: PortraitPictures): void {
    this.#reset.supersede(this.#current().id, "portraitPictures");
    this.#apply(setPortraitPicturesEdit(this.#current(), portraitPictures));
  }

  /** Makes it automatic without asking; the toast's undo brings the previous choice back. */
  resetPortraitPictures(): void {
    const slideshow = this.#current();
    const previous = slideshow.portraitPictures;
    if (previous === undefined) {
      return;
    }
    this.#apply(setPortraitPicturesEdit(slideshow, undefined));
    this.#reset.offer(
      slideshow.id,
      "portraitPictures",
      this.#ports.portraitPicturesResetText(),
      () => this.setPortraitPictures(previous),
    );
  }

  /** Reverses the picture's motion; an automatic one becomes the picture's own. */
  swapKenBurns(pictureId: string): void {
    const slideshow = this.#current();
    const index = slideshow.pictures.findIndex((picture) => picture.id === pictureId);
    const { from, to } = pictureKenBurns(
      index,
      this.#picture(pictureId),
      this.#ports.focusOf(pictureId),
    );
    this.setKenBurns(pictureId, { from: to, to: from });
  }

  /** The undo of a reset; a picture removed meanwhile has nothing to bring back. */
  #offerUndo(
    pictureId: string,
    setting: "kenBurns" | "timing",
    text: string,
    restore: () => void,
  ): void {
    this.#reset.offer(pictureId, setting, text, () => {
      if (this.#current().pictures.some((picture) => picture.id === pictureId)) {
        restore();
      }
    });
  }

  #picture(pictureId: string) {
    const slideshow = this.#current();
    const picture = slideshow.pictures.find((candidate) => candidate.id === pictureId);
    if (picture === undefined) {
      throw new Error(`slideshow "${slideshow.id}" holds no picture "${pictureId}"`);
    }
    return picture;
  }
}
