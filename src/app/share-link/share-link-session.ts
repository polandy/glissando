import type { Scheduler } from "../../ui-kit/scheduler";
import {
  ServerLibraryUnavailableError,
  type ShareLink,
} from "../../server-library/server-library-client";
import { isHomeNetworkOrigin } from "./home-network-origin";
import { DOM_EXCEPTION, isDomException } from "../../dom-exception/dom-exception";
import { DEFAULT_SHARE_EXPIRY, secondsOfExpiry, type ShareExpiryId } from "./share-expiry";
import { sharedLink, type SharedLink } from "./shared-link";
import {
  INITIAL_STATE,
  SHARE_LINK_REQUEST,
  SHARE_SHEET_VIEW,
  type ShareLinkRequest,
  type ShareLinkState,
} from "./share-link-state";

/** How long "Copy" reads "Copied" after copying the link. */
export const COPIED_FEEDBACK_MS = 2000;
export const NO_CLIPBOARD = "this browser offers no clipboard to copy the link to";

/** Each rejects with `ServerLibraryUnavailableError` when the server does not answer. */
export interface ShareLinkApi {
  /** The slideshow's link; null while it is not shared. */
  shareOf(slideshowId: string): Promise<ShareLink | null>;
  /** Makes the link, ending after `expiresInSeconds` if given, or answers the one there is. */
  share(slideshowId: string, expiresInSeconds: number | null): Promise<ShareLink>;
  /** Ends the link `expiresInSeconds` from now, or never when that is null; its token stays. */
  changeExpiry(slideshowId: string, expiresInSeconds: number | null): Promise<ShareLink>;
  /** Deletes the link; a link already off stays off. */
  unshare(slideshowId: string): Promise<void>;
}

/** What sharing by link needs of the browser and the server. */
export interface ShareLinkDevice {
  readonly api: ShareLinkApi;
  /** The origin the app is open at, e.g. `https://photos.example.org`. */
  readonly origin: string;
  readonly scheduler: Scheduler;
  /** The time now, in ms since the epoch. */
  now(): number;
  /** Null where the browser offers none, e.g. over plain http: the link stays selectable. */
  readonly clipboard: { writeText(text: string): Promise<void> } | null;
  /** The browser's share sheet (`navigator.share`); null where it has none. */
  readonly shareSheet: ((data: { title: string; url: string }) => Promise<void>) | null;
  /** Opens a URL in a new tab. */
  openTab(url: string): void;
}

export interface ShareLinkSessionPorts extends ShareLinkDevice {
  /** The link was turned off and the sheet closed: the toast "Link turned off". */
  onTurnedOff(): void;
  onError(error: unknown): void;
  log(error: unknown): void;
}

/** The share row's and sheet's state, with the private API calls behind them. */
export class ShareLinkSession {
  readonly #slideshowId: string;
  readonly #ports: ShareLinkSessionPorts;
  readonly #listeners = new Set<(state: ShareLinkState) => void>();
  #state: ShareLinkState = INITIAL_STATE;
  /** The request `state.unanswered` names, with what it asked for: "Try again" calls it. */
  #repeatUnanswered: (() => Promise<void>) | null = null;
  #cancelCopied: (() => void) | null = null;
  /** The latest reading of the link, which opening the sheet waits for. */
  #reading: Promise<void> = Promise.resolve();
  /** Counts the sheet's closings: a copy or a reading that lands after one does nothing more. */
  #closings = 0;

  constructor(slideshowId: string, ports: ShareLinkSessionPorts) {
    this.#slideshowId = slideshowId;
    this.#ports = ports;
  }

  get state(): ShareLinkState {
    return this.#state;
  }

  /** The app is open at an address only the home network reaches: the sheet's lemon note. */
  get atHomeNetworkAddress(): boolean {
    return isHomeNetworkOrigin(this.#ports.origin);
  }

  /** "Copy" shows only where the browser offers the clipboard. */
  get canCopy(): boolean {
    return this.#ports.clipboard !== null;
  }

  /** "Send …" shows only where the browser has a share sheet. */
  get canUseShareSheet(): boolean {
    return this.#ports.shareSheet !== null;
  }

  /** Called with every change; returns the unsubscribe function. */
  subscribe(listener: (state: ShareLinkState) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** Reads the link; while a reading is on its way, answers with that one. */
  load(): Promise<void> {
    if (this.#state.pending === SHARE_LINK_REQUEST.load) return this.#reading;
    return this.#request(SHARE_LINK_REQUEST.load, async () => {
      const link = await this.#ports.api.shareOf(this.#slideshowId);
      this.#set({ link: this.#shown(link) });
    });
  }

  /**
   * Enters the sheet; a slideshow read as not shared gets its link made, unless `make` is false.
   * `readAgain` drops the link held and reads it anew, as for a device slideshow's renewed copy.
   */
  async open({ readAgain = false, make = true } = {}): Promise<void> {
    this.#set({ sheet: SHARE_SHEET_VIEW.share, ...(readAgain && { link: undefined }) });
    const closings = this.#closings;
    if (this.#state.link === undefined) await this.load();
    if (make && closings === this.#closings) await this.#makeIfAbsent();
  }

  close(): void {
    this.#closings += 1;
    this.#stopCopied();
    this.#set({
      sheet: SHARE_SHEET_VIEW.closed,
      qrCodeShown: false,
      unanswered: null,
      makeFailed: false,
    });
  }

  /** Makes the link, with the default end. */
  makeLink(): Promise<void> {
    return this.#request(SHARE_LINK_REQUEST.create, async () => {
      const seconds = secondsOfExpiry(DEFAULT_SHARE_EXPIRY);
      const link = await this.#ports.api.share(this.#slideshowId, seconds);
      this.#set({ link: this.#shown(link) });
    });
  }

  /** Gives the link a new end, counted from now; its address stays. */
  changeExpiry(expiry: ShareExpiryId): Promise<void> {
    return this.#request(SHARE_LINK_REQUEST.changeExpiry, async () => {
      const seconds = secondsOfExpiry(expiry);
      const link = await this.#ports.api.changeExpiry(this.#slideshowId, seconds);
      this.#set({ link: this.#shown(link) });
    });
  }

  async copy(): Promise<void> {
    const url = this.#url();
    const clipboard = this.#ports.clipboard;
    if (clipboard === null) throw new Error(NO_CLIPBOARD);
    const closings = this.#closings;
    try {
      await clipboard.writeText(url);
    } catch (error) {
      this.#ports.onError(error);
      return;
    }
    if (closings !== this.#closings) return;
    this.#stopCopied();
    this.#cancelCopied = this.#ports.scheduler.after(COPIED_FEEDBACK_MS, () => {
      this.#cancelCopied = null;
      this.#set({ copied: false });
    });
    this.#set({ copied: true });
  }

  /** Hands the link to the browser's share sheet; dismissing it is no failure. */
  async shareVia(title: string): Promise<void> {
    const shareSheet = this.#ports.shareSheet;
    if (shareSheet === null) throw new Error("this browser has no share sheet to share the link");
    try {
      await shareSheet({ title, url: this.#url() });
    } catch (error) {
      if (isDomException(error, DOM_EXCEPTION.aborted)) return;
      this.#ports.onError(error);
    }
  }

  /** Writes an error to the log without telling the person. */
  log(error: unknown): void {
    this.#ports.log(error);
  }

  openAsViewer(): void {
    this.#ports.openTab(this.#url());
  }

  toggleQrCode(): void {
    this.#set({ qrCodeShown: !this.#state.qrCodeShown });
  }

  askTurnOff(): void {
    this.#set({ sheet: SHARE_SHEET_VIEW.confirmTurnOff, unanswered: null });
  }

  cancelTurnOff(): void {
    this.#set({ sheet: SHARE_SHEET_VIEW.share, unanswered: null });
  }

  turnOff(): Promise<void> {
    return this.#request(SHARE_LINK_REQUEST.turnOff, async () => {
      await this.#ports.api.unshare(this.#slideshowId);
      this.#closings += 1;
      this.#stopCopied();
      this.#set({ link: null, sheet: SHARE_SHEET_VIEW.closed, qrCodeShown: false });
      this.#ports.onTurnedOff();
    });
  }

  /** "Try again": repeats the request the server did not answer. */
  retry(): Promise<void> {
    if (this.#state.unanswered === null || this.#repeatUnanswered === null) {
      throw new Error("no request to try again: the server answered the last one");
    }
    if (this.#state.unanswered !== SHARE_LINK_REQUEST.load) return this.#repeatUnanswered();
    const closings = this.#closings;
    return this.#repeatUnanswered().then(() =>
      closings === this.#closings && this.#state.sheet === SHARE_SHEET_VIEW.share
        ? this.#makeIfAbsent()
        : undefined,
    );
  }

  /** The screen closed: nothing is scheduled any more. */
  dispose(): void {
    this.#closings += 1;
    this.#stopCopied();
    this.#listeners.clear();
  }

  #makeIfAbsent(): Promise<void> {
    return this.#state.link === null ? this.makeLink() : Promise.resolve();
  }

  /** Drops the request while another is pending. */
  #request(request: ShareLinkRequest, call: () => Promise<void>): Promise<void> {
    if (this.#state.pending !== null) return Promise.resolve();
    const running = this.#run(request, call);
    if (request === SHARE_LINK_REQUEST.load) this.#reading = running;
    return running;
  }

  async #run(request: ShareLinkRequest, call: () => Promise<void>): Promise<void> {
    this.#set({ pending: request, unanswered: null, makeFailed: false });
    try {
      await call();
      this.#set({ pending: null });
    } catch (error) {
      if (error instanceof ServerLibraryUnavailableError) {
        this.#repeatUnanswered = () => this.#request(request, call);
        this.#set({ pending: null, unanswered: request });
        return;
      }
      this.#set({ pending: null, makeFailed: request === SHARE_LINK_REQUEST.create });
      this.#ports.onError(error);
    }
  }

  #shown(link: ShareLink | null): SharedLink | null {
    return link === null ? null : sharedLink(link, this.#ports.origin, this.#ports.now());
  }

  #url(): string {
    const link = this.#state.link;
    if (link == null) throw new Error(`slideshow "${this.#slideshowId}" has no link to hand on`);
    return link.url;
  }

  #stopCopied(): void {
    this.#cancelCopied?.();
    this.#cancelCopied = null;
    if (this.#state.copied) this.#set({ copied: false });
  }

  #set(change: Partial<ShareLinkState>): void {
    this.#state = { ...this.#state, ...change };
    for (const listener of this.#listeners) listener(this.#state);
  }
}
