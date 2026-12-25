import type { FocusPass } from "../../library/focus-pass";
import { MediaNotFoundError, type LibraryStore } from "../../library/library-store";
import type { StoredPicture } from "../../library/stored-slideshow";
import type { SlideshowEditor } from "../editing/slideshow-editor";
import { inBackground } from "../errors/background";
import type { SetAsideGroup } from "../import/picture-culling";
import type { SetAsideHandover } from "../import/set-aside-handover";
import { thumbnailUrlsOf, type SetAsideOffer } from "../screens/slideshow/set-aside-offer";
import type { ScreenThumbnails } from "./screen-thumbnails.svelte";

export interface ScreenSetAsidePorts {
  readonly handover: SetAsideHandover;
  readonly slideshowId: string;
  readonly store: Pick<LibraryStore, "thumbnailBlob">;
  readonly thumbnails: Pick<ScreenThumbnails, "get" | "urls">;
  /** Looks for the focus of the pictures taken in. */
  readonly focusPass: Pick<FocusPass, "lookAgain">;
  /** Null until the slideshow is loaded. */
  readonly editor: () => SlideshowEditor | null;
  readonly onError: (error: unknown) => void;
  /** Aborted once the screen is left. */
  readonly left: AbortSignal;
}

const idsOf = (pictures: readonly StoredPicture[]) => pictures.map(({ id }) => id);

/** The pictures the import set aside, as the slideshow's screen offers and takes them in. */
export class ScreenSetAside {
  readonly #ports: ScreenSetAsidePorts;
  #groups = $state.raw<readonly SetAsideGroup[]>([]);
  /** Take-ins running or still to undo: they need the claim even when the list is empty. */
  #unsettled = 0;

  constructor(ports: ScreenSetAsidePorts) {
    this.#ports = ports;
  }

  get pictureIds(): readonly string[] {
    return idsOf(this.#pictures());
  }

  /** Follows the list; returns the unsubscribe function. */
  follow(): () => void {
    const { handover, slideshowId, thumbnails } = this.#ports;
    return handover.subscribe(() => {
      this.#groups = handover.groupsOf(slideshowId);
      thumbnails.urls.add(this.pictureIds);
    });
  }

  /** What the screen shows; `pictures` are the slideshow's own, where the kept ones are. */
  offer(pictures: readonly StoredPicture[]): SetAsideOffer {
    return {
      groups: this.#groups,
      count: this.pictureIds.length,
      pictures,
      urls: thumbnailUrlsOf([...pictures, ...this.#pictures()], this.#ports.thumbnails),
      onTakeIn: (pictureId) => inBackground(this.#takeIn([pictureId])),
      onTakeAllIn: () => inBackground(this.#takeIn(this.pictureIds)),
      onForget: () => inBackground(this.#ports.handover.forget(this.#ports.slideshowId)),
    };
  }

  /** A picture gone since its claim lapsed is no longer offered; any other failure is an error. */
  thumbnailFailed(error: unknown): void {
    if (error instanceof MediaNotFoundError && this.pictureIds.includes(error.mediaId)) {
      this.#ports.handover.takeOut(this.#ports.slideshowId, [error.mediaId]);
    } else {
      this.#ports.onError(error);
    }
  }

  /** The list shrinks at once; what cannot be taken in now goes back into it. */
  async #takeIn(pictureIds: readonly string[]): Promise<void> {
    const { handover, slideshowId, left, focusPass, onError } = this.#ports;
    const chosen = this.#pictures().filter(({ id }) => pictureIds.includes(id));
    this.#unsettled += 1;
    handover.takeOut(slideshowId, pictureIds);
    let stored: readonly StoredPicture[];
    try {
      stored = await this.#stillStored(chosen);
    } catch (error) {
      onError(error);
      return this.#settle(pictureIds);
    }
    const editor = this.#ports.editor();
    if (left.aborted || editor === null) return this.#settle(pictureIds);
    if (stored.length === 0) return this.#settle([]);
    const taken = idsOf(stored);
    editor.takeIn(stored, {
      onUndone: () => this.#settle(taken),
      // Released only once the slideshow that uses the pictures is stored.
      onKept: () => inBackground(editor.settled().then(() => this.#settle([]))),
    });
    focusPass.lookAgain(taken);
  }

  /** A take-in has ended, `putBack` returning to the list; an empty list needs no claim. */
  #settle(putBack: readonly string[]): void {
    const { handover, slideshowId } = this.#ports;
    this.#unsettled -= 1;
    handover.putBack(slideshowId, putBack);
    if (this.#unsettled === 0 && handover.groupsOf(slideshowId).length === 0) {
      inBackground(handover.forget(slideshowId));
    }
  }

  async #stillStored(pictures: readonly StoredPicture[]): Promise<readonly StoredPicture[]> {
    const stored: StoredPicture[] = [];
    for (const picture of pictures) {
      try {
        await this.#ports.store.thumbnailBlob(picture.id);
        stored.push(picture);
      } catch (error) {
        if (!(error instanceof MediaNotFoundError)) throw error;
      }
    }
    return stored;
  }

  #pictures(): readonly StoredPicture[] {
    return this.#groups.flatMap(({ pictures }) => pictures);
  }
}
