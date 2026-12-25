import { buildStoredSlideshow } from "../../compose";
import type { ImmichPhoto } from "../../immich/immich-client";
import type { PictureImport, PictureImportState, SkippedFile } from "../../import/picture-import";
import type { LibraryStore } from "../../library/library-store";
import type { StoredPicture, StoredSlideshow } from "../../library/stored-slideshow";
import { isQuotaExceeded } from "../../storage-quota/is-quota-exceeded";
import type { AfterCreation } from "../import/import-flow";
import { skippedNotices } from "../import/import-view";
import type { PictureIntake } from "../import/picture-intake";
import type { Navigator } from "../navigation/navigator";
import {
  IMMICH_SCREEN,
  sameRoute,
  SLIDESHOW_SCREEN,
  START_ROUTE,
  type Route,
} from "../navigation/route";
import { INFO_TONE, type Toaster, type ToastMessage } from "../toast/toaster";
import {
  NOTHING_READABLE,
  STORAGE_FULL,
  UNEXPECTED_PROBLEM,
  type NewSlideshowProblem,
  type NewSlideshowState,
} from "./new-slideshow-state";

export interface NewSlideshowFlowPorts {
  newIntake(): PictureIntake;
  readonly store: Pick<LibraryStore, "saveSlideshow">;
  newId(): string;
  now(): Date;
  language(): string;
  /** The title from the capture dates, distinct from the other slideshows' titles. */
  automaticTitle(slideshow: StoredSlideshow): Promise<string>;
  readonly navigator: Pick<Navigator, "route" | "open">;
  /** Has a song fetched for the stored slideshow, behind everything else. */
  chooseSong(slideshowId: string): void;
  /** Lets the import go on behind the stored slideshow. */
  created(slideshow: StoredSlideshow, intake: PictureIntake, after: AfterCreation): Promise<void>;
  readonly toaster: Pick<Toaster, "current" | "show">;
  madeText(): string;
  openLabel(): string;
  deleteAbandonedMedia(): void;
  reportError(error: unknown): void;
  log(error: unknown): void;
}

const IDLE: NewSlideshowState = { bringingIn: false, problem: null };

/** From "New slideshow" to the slideshow's screen (NAVIGATION.md, A new slideshow); never rejects. */
export class NewSlideshowFlow {
  readonly #ports: NewSlideshowFlowPorts;
  readonly #listeners = new Set<(state: NewSlideshowState) => void>();
  #state = IDLE;

  constructor(ports: NewSlideshowFlowPorts) {
    this.#ports = ports;
  }

  get state(): NewSlideshowState {
    return this.#state;
  }

  subscribe(listener: (state: NewSlideshowState) => void): () => void {
    this.#listeners.add(listener);
    listener(this.#state);
    return () => this.#listeners.delete(listener);
  }

  /** `chooseFiles` runs within the call: a browser opens its chooser only from the tap itself. */
  begin(
    sources: { readonly folder: boolean; readonly immich: boolean },
    ways: { chooseFiles(): void; ask(): void },
  ): void {
    if (this.#state.bringingIn) return;
    if (sources.folder || sources.immich) ways.ask();
    else ways.chooseFiles();
  }

  dismissProblem(): void {
    this.#publish(IDLE);
  }

  /** No files: the chooser was cancelled. */
  take(files: readonly File[]): Promise<void> {
    return this.#bringIn(files.length, (intake) => intake.addPictures(files));
  }

  /** Copies the pictures picked in Immich into a device slideshow, as `take` does files. */
  takeFromImmich(photos: readonly ImmichPhoto[]): Promise<void> {
    return this.#bringIn(photos.length, (intake) => intake.addImmichPhotos(photos));
  }

  async #bringIn(count: number, add: (intake: PictureIntake) => void): Promise<void> {
    if (count === 0 || this.#state.bringingIn) return;
    this.#publish({ bringingIn: true, problem: null });
    const intake = this.#ports.newIntake();
    let problem: NewSlideshowProblem | null;
    try {
      add(intake);
      const { pictures, skipped, storageFull, failed } = await firstStored(intake.pictures);
      if (pictures.length > 0) problem = await this.#create(pictures, intake);
      else if (storageFull) problem = { kind: STORAGE_FULL };
      else if (failed) problem = { kind: UNEXPECTED_PROBLEM };
      else problem = nothingReadable(count, skipped, intake.maxVideoBytes);
    } catch (error) {
      this.#ports.log(error);
      problem = { kind: isQuotaExceeded(error) ? STORAGE_FULL : UNEXPECTED_PROBLEM };
    }
    if (problem !== null) await this.#discard(intake);
    this.#publish({ bringingIn: false, problem });
  }

  async #create(pictures: readonly StoredPicture[], intake: PictureIntake): Promise<null> {
    const { store, newId, now, language, automaticTitle, navigator } = this.#ports;
    const built = buildStoredSlideshow({
      id: newId(),
      createdAt: now().toISOString(),
      pictures,
      songs: [],
      locale: language(),
    });
    const slideshow = { ...built, title: await automaticTitle(built) };
    await store.saveSlideshow(slideshow);
    this.#ports.chooseSong(slideshow.id);
    const show = sameRoute(navigator.route, START_ROUTE) || isNewSlideshowImmich(navigator.route);
    const made = show ? null : this.#tellMade(slideshow.id);
    await this.#ports.created(slideshow, intake, {
      show,
      endSaidAlready: () => made !== null && this.#ports.toaster.current === made,
    });
    return null;
  }

  #tellMade(slideshowId: string): ToastMessage {
    const made: ToastMessage = {
      text: this.#ports.madeText(),
      tone: INFO_TONE,
      action: {
        label: this.#ports.openLabel(),
        run: () => this.#ports.navigator.open({ screen: SLIDESHOW_SCREEN, slideshowId }),
      },
    };
    this.#ports.toaster.show(made);
    return made;
  }

  async #discard(intake: PictureIntake): Promise<void> {
    try {
      await intake.discard();
      this.#ports.deleteAbandonedMedia();
    } catch (error) {
      this.#ports.reportError(error);
    }
  }

  #publish(state: NewSlideshowState): void {
    this.#state = state;
    for (const listener of this.#listeners) listener(state);
  }
}

/** The Immich browser it was picked in, while the move back to the library lands. */
const isNewSlideshowImmich = (route: Route): boolean =>
  route.screen === IMMICH_SCREEN && route.slideshowId === null;

function nothingReadable(
  fileCount: number,
  skipped: readonly SkippedFile[],
  maxVideoBytes: number,
): NewSlideshowProblem {
  const refused = skippedNotices(skipped).videosRefused;
  return { kind: NOTHING_READABLE, count: fileCount - refused.length, refused, maxVideoBytes };
}

/** The import once it has its first picture, or ended without one. */
async function firstStored(pictures: PictureImport): Promise<PictureImportState> {
  const { promise, resolve } = Promise.withResolvers<PictureImportState>();
  const unfollow = pictures.subscribe((state) => {
    if (state.pictures.length > 0 || !state.busy) resolve(state);
  });
  const first = await promise;
  unfollow();
  return first;
}
