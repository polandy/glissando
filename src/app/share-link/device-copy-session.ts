import type { StoredPicture, StoredSlideshow } from "../../library/stored-slideshow";
import type { LinkCopies } from "../../server-library/link-copies";
import type { LinkCopyProgress, PublishedLinkCopy } from "../../server-library/link-copy";
import { LINK_COPY_FAILURE, LinkCopyError } from "../../server-library/link-copy-error";
import type { ShareLinkSession } from "./share-link-session";

/** Why no copy was made or updated, each with a notice of its own. */
const COPY_FAILURE = {
  /** The Glissando server did not answer. */
  unanswered: "unanswered",
  /** The server or the slideshow's quota has no room for the copy. */
  noRoom: "noRoom",
  /** As `unanswered`, for "Update the link": the link stays on, as it was. */
  updateUnanswered: "updateUnanswered",
  /** As `noRoom`, for "Update the link": the link stays on, as it was. */
  updateNoRoom: "updateNoRoom",
  /** The slideshow or its size could not be read as the sheet opened; also reported. */
  unexpected: "unexpected",
  /** The server did not answer when asked for a remembered copy's link. */
  unread: "unread",
} as const;

export type CopyFailure = (typeof COPY_FAILURE)[keyof typeof COPY_FAILURE];

/** The steps of the device slideshow's link sheet; at `link`, the link session's own state. */
export const DEVICE_COPY_STEP = {
  /** A remembered copy's link is being read. */
  reading: "reading",
  before: "before",
  copying: "copying",
  failed: "failed",
  link: "link",
} as const;

const STEP = DEVICE_COPY_STEP;

export type DeviceCopyState =
  | { readonly kind: typeof STEP.reading }
  | { readonly kind: typeof STEP.before; readonly sizeBytes: number; readonly clipCount: number }
  | { readonly kind: typeof STEP.copying; readonly done: number; readonly count: number }
  | { readonly kind: typeof STEP.failed; readonly failure: CopyFailure }
  /** `madeAt`: ISO 8601, when the copy's document was last sent. */
  | { readonly kind: typeof STEP.link; readonly madeAt: string };

export interface DeviceCopyPorts {
  /** The slideshow as it is stored now. */
  slideshow(): Promise<StoredSlideshow>;
  /** `publishLinkCopy` with its ports. */
  publish(
    slideshow: StoredSlideshow,
    onProgress: (progress: LinkCopyProgress) => void,
    signal: AbortSignal,
  ): Promise<PublishedLinkCopy>;
  /** `estimateLinkCopy` on this device's store. */
  estimate(slideshow: StoredSlideshow): Promise<number>;
  readonly copies: LinkCopies;
  onError(error: unknown): void;
}

const READING: DeviceCopyState = { kind: STEP.reading };

/** "Send a link" for a slideshow on this device: a copy on the Glissando server, then its link. */
export class DeviceCopySession {
  /** The copy's link, through `copyShareLinkApi`: the sheet at `link`, the chooser's row. */
  readonly link: ShareLinkSession;
  readonly #slideshowId: string;
  readonly #ports: DeviceCopyPorts;
  readonly #listeners = new Set<(state: DeviceCopyState) => void>();
  #state: DeviceCopyState = READING;
  /** The sheet before a copy, as last shown: where Cancel goes back to without a link. */
  #before: DeviceCopyState = READING;
  /** The upload on its way; Cancel and closing the sheet abort it. */
  #running: AbortController | null = null;
  /** What "Try again" repeats. */
  #retry: (() => Promise<void>) | null = null;

  constructor(slideshowId: string, link: ShareLinkSession, ports: DeviceCopyPorts) {
    this.#slideshowId = slideshowId;
    this.link = link;
    this.#ports = ports;
  }

  get state(): DeviceCopyState {
    return this.#state;
  }

  /** Called with every change; returns the unsubscribe function. */
  subscribe(listener: (state: DeviceCopyState) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** Reads the link of a remembered copy, for the chooser's row; nothing is sent without one. */
  load(): Promise<void> {
    return this.#finishedCopy() ? this.link.load() : Promise.resolve();
  }

  /** Enters the sheet: the link a remembered copy has, else the sheet before a copy. */
  async open(): Promise<void> {
    if (this.link.state.link) return this.#showLink();
    this.#set(READING);
    if (this.#finishedCopy()) {
      // Opening the link's sheet keeps the Share flow on it while the link is read.
      await this.link.open({ readAgain: true, make: false });
      if (this.link.state.unanswered !== null) {
        this.#fail(COPY_FAILURE.unread, () => this.open());
        return;
      }
      if (this.link.state.link) return this.#showLink();
    }
    try {
      const slideshow = await this.#ports.slideshow();
      const sizeBytes = await this.#ports.estimate(slideshow);
      const clipCount = slideshow.pictures.filter((picture) => !isStill(picture)).length;
      this.#before = { kind: STEP.before, sizeBytes, clipCount };
    } catch (error) {
      this.#fail(COPY_FAILURE.unexpected, () => this.open());
      this.#ports.onError(error);
      return;
    }
    this.#set(this.#before);
  }

  /** "Make the link": puts the copy on the server, then makes its link. */
  makeLink(): Promise<void> {
    return this.#publish();
  }

  /** "Update the link": publishes the slideshow again into the same copy; the address stays. */
  update(): Promise<void> {
    return this.#publish();
  }

  /** Stops the upload; what was sent is reused by the next one. */
  cancel(): void {
    if (this.#running === null) return;
    this.#running.abort();
    this.#running = null;
    this.#set(this.link.state.link ? this.#linkState() : this.#before);
  }

  /** "Try again": repeats what failed. */
  retry(): Promise<void> {
    if (this.#retry === null) throw new Error("no copy to try again: nothing failed");
    return this.#retry();
  }

  /** The sheet closed: an upload stops. */
  close(): void {
    this.cancel();
  }

  /** The screen closed. */
  dispose(): void {
    this.cancel();
    this.#listeners.clear();
    this.link.dispose();
  }

  async #publish(): Promise<void> {
    if (this.#running !== null) return;
    const running = new AbortController();
    this.#running = running;
    const updating = Boolean(this.link.state.link);
    const copyBefore = this.#ports.copies.get(this.#slideshowId)?.copyId;
    try {
      const slideshow = await this.#ports.slideshow();
      this.#set({ kind: STEP.copying, done: 0, count: slideshow.pictures.filter(isStill).length });
      await this.#ports.publish(
        slideshow,
        ({ done, count }) => {
          if (!running.signal.aborted) this.#set({ kind: STEP.copying, done, count });
        },
        running.signal,
      );
    } catch (error) {
      if (running.signal.aborted) return;
      this.#running = null;
      const failure = failureOf(error, updating);
      if (failure !== undefined) return this.#fail(failure, () => this.#publish());
      this.#set(this.link.state.link ? this.#linkState() : this.#before);
      this.#ports.onError(error);
      return;
    }
    if (running.signal.aborted) return;
    this.#running = null;
    // A copy made anew, also for one the server had lost, has its link read again or made.
    await this.#showLink(this.#ports.copies.get(this.#slideshowId)?.copyId !== copyBefore);
  }

  async #showLink(readAgain = false): Promise<void> {
    this.#set(this.#linkState());
    await this.link.open({ readAgain });
  }

  #linkState(): DeviceCopyState {
    const entry = this.#ports.copies.get(this.#slideshowId);
    if (entry === undefined) throw new Error(`slideshow "${this.#slideshowId}" has no link copy`);
    return { kind: STEP.link, madeAt: entry.madeAt };
  }

  #finishedCopy(): boolean {
    return this.#ports.copies.get(this.#slideshowId)?.finished === true;
  }

  #fail(failure: CopyFailure, retry: () => Promise<void>): void {
    this.#retry = retry;
    this.#set({ kind: STEP.failed, failure });
  }

  #set(state: DeviceCopyState): void {
    this.#state = state;
    for (const listener of this.#listeners) listener(state);
  }
}

function isStill(picture: StoredPicture): boolean {
  return picture.video === undefined;
}

/** The notice a failure gets; `undefined` for one the app reports as unexpected. */
function failureOf(error: unknown, updating: boolean): CopyFailure | undefined {
  if (!(error instanceof LinkCopyError)) return undefined;
  if (error.reason === LINK_COPY_FAILURE.serverUnavailable) {
    return updating ? COPY_FAILURE.updateUnanswered : COPY_FAILURE.unanswered;
  }
  const noRoom: readonly string[] = [
    LINK_COPY_FAILURE.quotaExceeded,
    LINK_COPY_FAILURE.serverStorageFull,
  ];
  if (!noRoom.includes(error.reason)) return undefined;
  return updating ? COPY_FAILURE.updateNoRoom : COPY_FAILURE.noRoom;
}
