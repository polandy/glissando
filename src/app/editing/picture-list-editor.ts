import { BY_CAPTURE_DATE } from "../../library/added-placement";
import {
  moveGroup as moveGroupInSlideshow,
  shiftGroup as shiftGroupInSlideshow,
} from "../../library/group-edits";
import {
  restoreOrder,
  shuffleSlideshow,
  sortSlideshowByCaptureDate,
} from "../../library/shuffle-edits";
import {
  addPictures,
  removePicture,
  renameSlideshow,
  restorePictures,
  setPictureCaption,
} from "../../library/slideshow-edits";
import type { StoredPicture, StoredSlideshow } from "../../library/stored-slideshow";
import type { Toaster } from "../toast/toaster";
import type { AddUndo, AddUndoOutcome } from "./add-undo";
import type { OrderUndo } from "./order-undo";
import type { RemovalUndo } from "./removal-undo";
import type { ResetUndo } from "./reset-undo";

/** What `PictureListEditor` needs from the screen to word its toasts. */
export interface PictureListPorts {
  readonly toaster: Pick<Toaster, "show">;
  /** Why the last picture stays, and how to discard the whole slideshow instead. */
  readonly lastPictureText: () => string;
  /** The undo toast's text after a picture's caption was cleared. */
  readonly captionClearedText: () => string;
  /** Why removing every picture of a selection is refused instead. */
  readonly everyPictureText: () => string;
  /** The title from the capture dates, which an emptied title falls back to. */
  readonly automaticTitle: (slideshow: StoredSlideshow) => string;
  /** The undo toast's text after `count` pictures were shuffled. */
  readonly shuffledText: (count: number) => string;
  /** The undo toast's text after `count` pictures were sorted by capture date. */
  readonly sortedByDateText: (count: number) => string;
  /** Uniform in [0, 1); what a shuffle draws its order from. */
  readonly random: () => number;
}

/** The undo toasts `PictureListEditor` extends with its own removals and additions. */
export interface PictureListUndos {
  readonly removal: RemovalUndo;
  readonly add: AddUndo;
  readonly order: OrderUndo;
  readonly reset: ResetUndo;
}

/** Pictures, order, captions, title; another edit ends the removal batch, so undo can't shift. */
export class PictureListEditor {
  readonly #ports: PictureListPorts;
  readonly #undos: PictureListUndos;
  readonly #current: () => StoredSlideshow;
  readonly #apply: (slideshow: StoredSlideshow) => void;

  constructor(
    ports: PictureListPorts,
    undos: PictureListUndos,
    current: () => StoredSlideshow,
    apply: (slideshow: StoredSlideshow) => void,
  ) {
    this.#ports = ports;
    this.#undos = undos;
    this.#current = current;
    this.#apply = apply;
  }

  /** The last picture stays; asking to remove it explains why in a toast. */
  remove(pictureId: string): void {
    if (this.#current().pictures.length < 2) {
      this.#ports.toaster.show({ text: this.#ports.lastPictureText(), tone: "info" });
      return;
    }
    this.#removeOne(pictureId);
  }

  /** At least one picture stays, so removing all is refused; a single id keeps `remove`'s text. */
  removeGroup(pictureIds: readonly string[]): void {
    if (pictureIds.length === 1) {
      this.remove(pictureIds[0] as string);
      return;
    }
    if (new Set(pictureIds).size >= this.#current().pictures.length) {
      this.#ports.toaster.show({ text: this.#ports.everyPictureText(), tone: "info" });
      return;
    }
    for (const pictureId of pictureIds) {
      this.#removeOne(pictureId);
    }
  }

  /** Pictures just added on the add screen: the toast's undo takes those still here out. */
  offerAddUndo(pictureIds: readonly string[]): void {
    this.#undos.add.offer(pictureIds);
  }

  /** Adds pictures at their place by capture date; the toast's undo takes them out again. */
  takeIn(pictures: readonly StoredPicture[], outcome: AddUndoOutcome): void {
    this.#undos.removal.end();
    this.#apply(addPictures(this.#current(), pictures, BY_CAPTURE_DATE));
    this.#undos.add.offer(
      pictures.map(({ id }) => id),
      outcome,
    );
  }

  /** Moves the group contiguous to the slot before the picture at `insertion` (a drop). */
  moveGroup(pictureIds: readonly string[], insertion: number): void {
    const moved = moveGroupInSlideshow(this.#current(), pictureIds, insertion);
    if (moved !== this.#current()) {
      this.#undos.removal.end();
      this.#apply(moved);
    }
  }

  /** Moves the group by `offset` steps (Earlier/Later or Shift+arrows), clamped to the ends. */
  shiftGroup(pictureIds: readonly string[], offset: number): void {
    const shifted = shiftGroupInSlideshow(this.#current(), pictureIds, offset);
    if (shifted !== this.#current()) {
      this.#undos.removal.end();
      this.#apply(shifted);
    }
  }

  /** The toast undoes just the order, so a caption typed meanwhile stays. */
  shuffle(): void {
    const before = this.#current();
    const shuffled = shuffleSlideshow(before, this.#ports.random);
    if (shuffled === before) {
      return;
    }
    this.#undos.removal.end();
    this.#apply(shuffled);
    this.#offerOrderUndo(this.#ports.shuffledText(shuffled.pictures.length), before);
  }

  /** Ends the user's own order; does nothing while the order is not own. */
  sortByDate(): void {
    const before = this.#current();
    const sorted = sortSlideshowByCaptureDate(before);
    if (sorted === before) {
      return;
    }
    this.#undos.removal.end();
    this.#apply(sorted);
    this.#offerOrderUndo(this.#ports.sortedByDateText(sorted.pictures.length), before);
  }

  #offerOrderUndo(text: string, before: StoredSlideshow): void {
    const previousIds = before.pictures.map((picture) => picture.id);
    this.#undos.order.offer(text, () =>
      this.#apply(restoreOrder(this.#current(), previousIds, before.ownOrder)),
    );
  }

  rename(typed: string): void {
    const slideshow = this.#current();
    const automatic = this.#ports.automaticTitle(slideshow);
    this.#apply(renameSlideshow(slideshow, typed, automatic));
  }

  /** Stores the caption as typed, normalised; a keystroke that changes nothing stores nothing. */
  setCaption(pictureId: string, typed: string): void {
    this.#undos.reset.supersede(pictureId, "caption");
    const slideshow = this.#current();
    const edited = setPictureCaption(slideshow, pictureId, typed);
    const index = slideshow.pictures.findIndex((picture) => picture.id === pictureId);
    if (edited.pictures[index]?.caption !== this.#picture(pictureId).caption) {
      this.#apply(edited);
    }
  }

  /** Removes the caption at once; the toast's undo brings the previous text back. */
  clearCaption(pictureId: string): void {
    const previous = this.#picture(pictureId).caption;
    if (previous === undefined) {
      return;
    }
    this.setCaption(pictureId, "");
    this.#undos.reset.offer(pictureId, "caption", this.#ports.captionClearedText(), () => {
      if (this.#current().pictures.some((picture) => picture.id === pictureId)) {
        this.setCaption(pictureId, previous);
      }
    });
  }

  /** Removes one picture at once, adding it to the shown removal batch. */
  #removeOne(pictureId: string): void {
    const slideshow = this.#current();
    const { slideshow: edited, removed } = removePicture(slideshow, pictureId);
    this.#undos.removal.add(removed, (removals) =>
      this.#apply(restorePictures(this.#current(), removals)),
    );
    this.#apply(edited);
  }

  #picture(pictureId: string) {
    const picture = this.#current().pictures.find((candidate) => candidate.id === pictureId);
    if (picture === undefined) {
      throw new Error(`slideshow "${this.#current().id}" holds no picture "${pictureId}"`);
    }
    return picture;
  }
}
