import { withDurationOf } from "../composed-duration/stamp-duration";
import type { OwnKenBurns } from "../../library/own-ken-burns";
import type { SlideshowTransition, TransitionChoice } from "../../library/own-timing";
import type { PortraitPictures } from "../../library/portrait-pictures";
import { setSlideshowEnergyPacing } from "../../library/slideshow-edits";
import type { StoredPicture, StoredSlideshow } from "../../library/stored-slideshow";
import type { AddUndoOutcome } from "./add-undo";
import type { CardSettingsEditor } from "./card-settings-editor";
import type { ChapterSettingsEditor } from "./chapter-settings-editor";
import { EditSaver } from "./edit-saver";
import { EditorUndos } from "./editor-undos";
import { MusicAndCardEdits } from "./music-and-card-edits";
import type { LookSettingsEditor } from "./look-settings-editor";
import type { MoodSettingsEditor } from "./mood-settings-editor";
import type { MusicSettingsEditor } from "./music-settings-editor";
import type { PairEditor } from "./pair-editor";
import type { PictureListEditor } from "./picture-list-editor";
import type { PictureSettingsEditor } from "./picture-settings-editor";
import type { SlideshowEditorPorts } from "./slideshow-editor-ports";
import { createSubEditors } from "./slideshow-sub-editors";
import type { VideoSettingsEditor } from "./video-settings-editor";

/** The slideshow screen's edits, each stored at once; any other edit ends the removal batch. */
export class SlideshowEditor extends MusicAndCardEdits {
  readonly #listeners = new Set<(slideshow: StoredSlideshow) => void>();
  #slideshow: StoredSlideshow;
  readonly #undos: EditorUndos;
  readonly #saver: EditSaver;
  readonly #pictureSettings: PictureSettingsEditor;
  readonly #pictureList: PictureListEditor;
  readonly #pairs: PairEditor;
  protected readonly musicSettings: MusicSettingsEditor;
  protected readonly cardSettings: CardSettingsEditor;
  /** The clip settings of the video slides. */
  readonly video: VideoSettingsEditor;
  /** The automatic and added trip chapters (TRIP_CHAPTERS.md). */
  readonly chapters: ChapterSettingsEditor;
  /** The slideshow's colour grade (ADR-0044). */
  readonly look: LookSettingsEditor;
  /** The slideshow's mood (ADR-0045). */
  readonly mood: MoodSettingsEditor;

  constructor(initial: StoredSlideshow, ports: SlideshowEditorPorts) {
    super();
    this.#slideshow = initial;
    this.#saver = new EditSaver(initial, {
      store: ports.store,
      onError: ports.onError,
      onRefused: (shown, reason) => {
        this.#undos.removal.end();
        this.#show(shown);
        ports.onRefused(reason);
      },
      onGone: () => {
        this.#undos.removal.end();
        ports.onGone();
      },
    });
    this.#undos = new EditorUndos(ports, {
      current: () => this.#slideshow,
      apply: (slideshow) => this.#apply(slideshow),
      track: (work) => this.#saver.track(work),
    });
    const subEditors = createSubEditors(
      ports,
      this.#undos,
      () => this.#slideshow,
      (slideshow) => this.#apply(slideshow),
    );
    this.#pictureSettings = subEditors.pictureSettings;
    this.#pictureList = subEditors.pictureList;
    this.#pairs = subEditors.pairs;
    this.musicSettings = subEditors.musicSettings;
    this.cardSettings = subEditors.cardSettings;
    this.video = subEditors.video;
    this.chapters = subEditors.chapters;
    this.look = subEditors.look;
    this.mood = subEditors.mood;
  }

  get slideshow(): StoredSlideshow {
    return this.#slideshow;
  }

  /** Called with every edit; returns the unsubscribe function. */
  subscribe(listener: (slideshow: StoredSlideshow) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** See `EditSaver.subscribeSaving`. */
  subscribeSaving(listener: (saving: boolean) => void): () => void {
    return this.#saver.subscribeSaving(listener);
  }

  /** The last picture stays; asking to remove it explains why in a toast. */
  remove(pictureId: string): void {
    this.#pictureList.remove(pictureId);
  }

  /** At least one picture stays, so removing all is refused; a single id keeps `remove`'s text. */
  removeGroup(pictureIds: readonly string[]): void {
    this.#pictureList.removeGroup(pictureIds);
  }

  /** Pictures just added on the add screen: the toast's undo takes those still here out. */
  offerAddUndo(pictureIds: readonly string[]): void {
    this.#pictureList.offerAddUndo(pictureIds);
  }

  /** Adds pictures at their place by capture date; the toast's undo takes them out again. */
  takeIn(pictures: readonly StoredPicture[], outcome: AddUndoOutcome): void {
    this.#pictureList.takeIn(pictures, outcome);
  }

  /** Moves the group contiguous to the slot before the picture at `insertion` (a drop). */
  moveGroup(pictureIds: readonly string[], insertion: number): void {
    this.#pictureList.moveGroup(pictureIds, insertion);
  }

  /** Moves the group by `offset` steps (Earlier/Later or Shift+arrows), clamped to the ends. */
  shiftGroup(pictureIds: readonly string[], offset: number): void {
    this.#pictureList.shiftGroup(pictureIds, offset);
  }

  /** Puts the pictures in a new random order; the toast's undo brings the old one back. */
  shuffle(): void {
    this.#pictureList.shuffle();
  }

  /** Puts every picture back in capture-date order; the toast's undo brings the own order back. */
  sortByDate(): void {
    this.#pictureList.sortByDate();
  }

  rename(typed: string): void {
    this.#pictureList.rename(typed);
  }

  setKenBurns(pictureId: string, kenBurns: OwnKenBurns): void {
    this.#pictureSettings.setKenBurns(pictureId, kenBurns);
  }

  resetKenBurns(pictureId: string): void {
    this.#pictureSettings.resetKenBurns(pictureId);
  }

  setDuration(pictureId: string, durationMs: number): void {
    this.#pictureSettings.setDuration(pictureId, durationMs);
  }

  setTransition(pictureId: string, transition: TransitionChoice): void {
    this.#pictureSettings.setTransition(pictureId, transition);
  }

  resetTiming(pictureId: string): void {
    this.#pictureSettings.resetTiming(pictureId);
  }

  setSlideshowTransition(transition: SlideshowTransition): void {
    this.#pictureSettings.setSlideshowTransition(transition);
  }

  resetSlideshowTransition(): void {
    this.#pictureSettings.resetSlideshowTransition();
  }

  setPortraitPictures(portraitPictures: PortraitPictures): void {
    this.#pictureSettings.setPortraitPictures(portraitPictures);
  }

  resetPortraitPictures(): void {
    this.#pictureSettings.resetPortraitPictures();
  }

  /** Marks the picture never to be composed into a portrait pair, or lets it be again. */
  setPictureAlone(pictureId: string, alone: boolean): void {
    this.#pairs.setAlone(pictureId, alone);
  }

  /** Splits the portrait pair the picture belongs to; the toast's undo pairs them again. */
  splitPair(pictureId: string): void {
    this.#pairs.split(pictureId);
  }

  /** Pairs an alone picture with its neighbour again; the toast's undo marks it alone again. */
  rejoinPair(pictureId: string): void {
    this.#pairs.rejoin(pictureId);
  }

  /** The Mood sheet's "Follow the music's energy" switch (ADR-0046): stores at once. */
  setEnergyPacing(on: boolean): void {
    this.#apply(setSlideshowEnergyPacing(this.#slideshow, on));
  }

  /** Reverses the picture's motion; an automatic one becomes the picture's own. */
  swapKenBurns(pictureId: string): void {
    this.#pictureSettings.swapKenBurns(pictureId);
  }

  /** Stores the caption as typed, normalised; a keystroke that changes nothing stores nothing. */
  setCaption(pictureId: string, typed: string): void {
    this.#pictureList.setCaption(pictureId, typed);
  }

  clearCaption(pictureId: string): void {
    this.#pictureList.clearCaption(pictureId);
  }

  /** Resolves once every edit made so far is stored (or reported as failed). */
  settled(): Promise<void> {
    return this.#saver.settled();
  }

  /** Shows the stamp the store restamped on its own (beats found); nothing to save. */
  adoptDurationStamp(stamped: StoredSlideshow): void {
    const { durationMs, durationApproximate } = stamped;
    const shown = this.#slideshow;
    if (shown.durationMs === durationMs && shown.durationApproximate === durationApproximate) {
      return;
    }
    this.#show(withDurationOf(shown, stamped));
  }

  /** Shows an edit made to the stored slideshow behind this editor, so the next save keeps it. */
  takeOver(edit: (slideshow: StoredSlideshow) => StoredSlideshow): void {
    const edited = edit(this.#slideshow);
    // A save under way would store the version without the edit last.
    if (this.#saver.pending) {
      this.#apply(edited);
      return;
    }
    this.#saver.adopt(edited);
    this.#show(edited);
  }

  /** The screen closes: its undo toast would act on a slideshow no longer shown. */
  dispose(): void {
    this.#undos.end();
  }

  #apply(slideshow: StoredSlideshow): void {
    if (this.#saver.gone) {
      return;
    }
    this.#saver.save(slideshow);
    this.#show(slideshow);
  }

  #show(slideshow: StoredSlideshow): void {
    this.#slideshow = slideshow;
    for (const listener of this.#listeners) {
      listener(slideshow);
    }
  }
}
