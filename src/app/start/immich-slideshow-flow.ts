import { buildStoredSlideshow } from "../../compose";
import type { ImmichPhoto } from "../../immich/immich-client";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import { ServerLibraryUnavailableError } from "../../server-library/server-library-client";
import { DEVICE_HOME } from "../import/import-session-types";
import type { PictureIntake } from "../import/picture-intake";
import type { Navigator } from "../navigation/navigator";
import { IMMICH_SCREEN, START_ROUTE } from "../navigation/route";
import type { SlideshowHome } from "../routes/slideshow-storage";
import type { NewSlideshowFlow } from "./new-slideshow-flow";

export interface ImmichSlideshowState {
  /** Confirmed, and the slideshow's screen is not open yet. */
  readonly creating: boolean;
  /** The Glissando server did not answer the last confirmation; the selection stays. */
  readonly serverDown: boolean;
}

export interface ImmichSlideshowFlowPorts {
  readonly navigator: Pick<Navigator, "open" | "backTo">;
  /** Brings the pictures into a device slideshow behind the library's banner. */
  readonly library: Pick<NewSlideshowFlow, "takeFromImmich">;
  newIntake(): PictureIntake;
  newId(): string;
  now(): Date;
  language(): string;
  /** The title from the capture dates, distinct from the other slideshows' titles. */
  automaticTitle(slideshow: StoredSlideshow): Promise<string>;
  /** Rejects with `ServerLibraryUnavailableError` when the server does not answer. */
  createOnServer(slideshow: StoredSlideshow): Promise<StoredSlideshow>;
  /** Has a song fetched for the server slideshow, behind everything else. */
  chooseSong(slideshowId: string): void;
  /** Opens the new slideshow's screen. */
  show(slideshowId: string): void;
  reportError(error: unknown): void;
}

const IDLE: ImmichSlideshowState = { creating: false, serverDown: false };

/** Pictures picked in Immich for a new slideshow, straight to its screen (NEW_SLIDESHOW_HOME.md). */
export class ImmichSlideshowFlow {
  readonly #ports: ImmichSlideshowFlowPorts;
  readonly #listeners = new Set<(state: ImmichSlideshowState) => void>();
  #state = IDLE;
  #home: SlideshowHome = DEVICE_HOME;
  #browsing: object = {};

  constructor(ports: ImmichSlideshowFlowPorts) {
    this.#ports = ports;
  }

  get state(): ImmichSlideshowState {
    return this.#state;
  }

  /** What the browser's selection is kept by: one per visit. */
  get browsing(): object {
    return this.#browsing;
  }

  /** A device slideshow downloads videos; a server slideshow keeps none. */
  get withVideos(): boolean {
    return this.#home === DEVICE_HOME;
  }

  subscribe(listener: (state: ImmichSlideshowState) => void): () => void {
    this.#listeners.add(listener);
    listener(this.#state);
    return () => this.#listeners.delete(listener);
  }

  /** The home follows the source: the server when one is on, else this device. */
  open(home: SlideshowHome): void {
    this.#home = home;
    this.#browsing = {};
    this.#publish(IDLE);
    this.#ports.navigator.open({ screen: IMMICH_SCREEN, opened: null, slideshowId: null });
  }

  /** Never rejects; ignored while a slideshow is being made. */
  async take(photos: readonly ImmichPhoto[]): Promise<void> {
    if (this.#state.creating || photos.length === 0) return;
    if (this.#home === DEVICE_HOME) {
      this.#ports.navigator.backTo(START_ROUTE);
      await this.#ports.library.takeFromImmich(photos);
      return;
    }
    this.#publish({ creating: true, serverDown: false });
    try {
      const created = await this.#createOnServer(photos);
      this.#ports.chooseSong(created.id);
      this.#ports.show(created.id);
      this.#publish(IDLE);
    } catch (error) {
      const serverDown = error instanceof ServerLibraryUnavailableError;
      if (!serverDown) this.#ports.reportError(error);
      this.#publish({ creating: false, serverDown });
    }
  }

  async #createOnServer(photos: readonly ImmichPhoto[]): Promise<StoredSlideshow> {
    const { newIntake, newId, now, language, automaticTitle, createOnServer } = this.#ports;
    const intake = newIntake();
    await intake.linkImmichPhotos(photos);
    const built = buildStoredSlideshow({
      id: newId(),
      createdAt: now().toISOString(),
      pictures: intake.pictures.state.pictures,
      songs: [],
      locale: language(),
    });
    return createOnServer({ ...built, title: await automaticTitle(built) });
  }

  #publish(state: ImmichSlideshowState): void {
    this.#state = state;
    for (const listener of this.#listeners) listener(state);
  }
}
