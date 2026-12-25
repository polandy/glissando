import { ServerLibraryUnavailableError } from "../../server-library/server-library-client";
import { TOO_MANY_ATTEMPTS, TvRefusedError, type TvClient } from "../../server-library/tv-client";
import { isCompleteTvCode, normaliseTvCode } from "./tv-code";
import type { TvRemoteHolder } from "./tv-remote-holder";
import { inBackground } from "../errors/background";

/** What the TV opens to pair (tv_remote/TV_PAGE.md). */
const TV_PATH = "/tv";

/** A server slideshow as a card in the sheet's pick step. */
export interface TvSlideshowCard {
  readonly id: string;
  readonly title: string;
  readonly pictureCount: number;
  readonly durationSeconds: number;
  readonly durationApproximate?: boolean | undefined;
}

/** The calls the sheet makes; each rejects with `ServerLibraryUnavailableError` as `TvClient`. */
export interface TvApi extends TvClient {
  /** The server's slideshows in the start screen's order. */
  listSlideshows(): Promise<readonly TvSlideshowCard[]>;
}

export interface TvSessionPorts {
  readonly api: TvApi;
  /** The origin the app is open at, e.g. `https://photos.example.org`. */
  readonly origin: string;
  /** Takes over the TV once it shows a slideshow. */
  readonly holder: Pick<TvRemoteHolder, "hold" | "heldFor">;
  /** Opens the remote's screen of the slideshow the TV shows. */
  openRemote(slideshowId: string): void;
  onError(error: unknown): void;
  /** A failure nobody waits on: a disconnect the server did not answer. */
  log(error: unknown): void;
}

/** "pick": connected, choosing the slideshow. */
export type TvSheetStep = "closed" | "code" | "pick";

export const CLAIM_REQUEST = "claim";
/** Why the server refused a code: it matches no TV, or too many wrong ones came before. */
export const NO_MATCH = "noMatch";
export const TOO_MANY = "tooMany";

/** The requests made one at a time; the list is read beside them. */
export type TvRequest = typeof CLAIM_REQUEST | "show";

export interface TvSessionState {
  readonly step: TvSheetStep;
  /** The letters typed so far, normalised. */
  readonly code: string;
  readonly refused: typeof NO_MATCH | typeof TOO_MANY | null;
  /** The code of the TV the sheet is connected to. */
  readonly connectedCode: string | null;
  /** Undefined until the server answered. */
  readonly slideshows: readonly TvSlideshowCard[] | undefined;
  /** The list is on its way. */
  readonly listing: boolean;
  /** The server did not answer the list; "Try again" reads it once more. */
  readonly listUnanswered: boolean;
  readonly selected: string | null;
  /** The slideshow `show` found no longer on the server. */
  readonly gone: string | null;
  /** The request on its way to the server. */
  readonly pending: TvRequest | null;
  /** The request the server did not answer; "Try again" repeats it. */
  readonly unanswered: TvRequest | null;
  /** The TV was closed before it showed anything: the code step says so. */
  readonly tvClosed: boolean;
}

const CLOSED: TvSessionState = {
  step: "closed",
  code: "",
  refused: null,
  connectedCode: null,
  slideshows: undefined,
  listing: false,
  listUnanswered: false,
  selected: null,
  gone: null,
  pending: null,
  unanswered: null,
  tvClosed: false,
};

/** "Show on TV": from the TV's code through choosing a slideshow to its remote. */
export class TvSession {
  /** The slideshow whose screen opened the sheet; null from the start screen. */
  readonly openedFrom: string | null;
  readonly #ports: TvSessionPorts;
  readonly #listeners = new Set<(state: TvSessionState) => void>();
  #state: TvSessionState = CLOSED;
  /** The claimed session's secret until it is shown, disconnected or forgotten. */
  #remoteSecret: string | null = null;
  /** An answer landing after a closing changes nothing, and a claim is disconnected. */
  #closings = 0;

  constructor(openedFrom: string | null, ports: TvSessionPorts) {
    this.openedFrom = openedFrom;
    this.#ports = ports;
  }

  get state(): TvSessionState {
    return this.#state;
  }

  /** What to open in the TV's browser, e.g. `photos.example.org/tv`. */
  get tvAddress(): string {
    return `${new URL(this.#ports.origin).host}${TV_PATH}`;
  }

  /** Called with every change; returns the unsubscribe function. */
  subscribe(listener: (state: TvSessionState) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** Opens the held TV's remote, else the sheet; a complete `code` connects at once. */
  open(code = ""): void {
    const from = this.openedFrom;
    if (from !== null && this.#ports.holder.heldFor(from) !== null) {
      this.#ports.openRemote(from);
      return;
    }
    this.#set({ ...CLOSED, step: "code" });
    inBackground(this.type(code));
  }

  /** A complete code connects at once; settles once the server has answered it. */
  type(typed: string): Promise<void> {
    const code = normaliseTvCode(typed);
    const { pending, refused } = this.#state;
    if (pending === CLAIM_REQUEST || refused === TOO_MANY) return Promise.resolve();
    // A refused character leaves an unfinished code as it was, and what the sheet says about it.
    if (code === this.#state.code && !isCompleteTvCode(code)) return Promise.resolve();
    this.#set({ code, refused: null, tvClosed: false, unanswered: null });
    return isCompleteTvCode(code) ? this.#claim() : Promise.resolve();
  }

  #claim(): Promise<void> {
    const code = this.#state.code;
    return this.#request(CLAIM_REQUEST, async (closedSince) => {
      let secret: string;
      try {
        secret = await this.#ports.api.claim(code);
      } catch (error) {
        if (!(error instanceof TvRefusedError)) throw error;
        if (error.refusal === "noSuchCode") {
          if (!closedSince()) this.#set({ code: "", refused: NO_MATCH });
          return;
        }
        if (error.refusal !== TOO_MANY_ATTEMPTS) throw error;
        if (!closedSince()) this.#set({ refused: TOO_MANY });
        return;
      }
      if (closedSince()) {
        this.#disconnect(secret);
        return;
      }
      this.#remoteSecret = secret;
      this.#set({ step: "pick", connectedCode: code, pending: null });
      inBackground(this.#list());
    });
  }

  select(slideshowId: string): void {
    this.#set({ selected: slideshowId });
  }

  show(): Promise<void> {
    const secret = this.#remoteSecret;
    const { selected: slideshowId, connectedCode: tvCode } = this.#state;
    if (secret === null || tvCode === null || slideshowId === null) {
      return Promise.reject(new Error("nothing to show: no TV connected or no slideshow chosen"));
    }
    return this.#request("show", async (closedSince) => {
      try {
        await this.#ports.api.show(secret, slideshowId);
      } catch (error) {
        if (!(error instanceof TvRefusedError)) throw error;
        if (error.refusal === "noSuchTv") {
          if (closedSince()) return;
          this.#remoteSecret = null;
          this.#set({ step: "code", code: "", connectedCode: null, tvClosed: true });
          return;
        }
        if (error.refusal !== "notFound") throw error;
        if (closedSince()) return;
        this.#set({ gone: slideshowId });
        inBackground(this.#list());
        return;
      }
      if (closedSince()) return;
      this.#remoteSecret = null;
      this.#ports.holder.hold({ secret, tvCode, slideshowId });
      this.close();
      this.#ports.openRemote(slideshowId);
    });
  }

  /** Closing before a slideshow was shown disconnects the TV, which nothing could control after. */
  close(): void {
    this.#closings += 1;
    const secret = this.#remoteSecret;
    this.#remoteSecret = null;
    if (secret !== null) this.#disconnect(secret);
    this.#set(CLOSED);
  }

  /** Writes an error to the log without telling the person. */
  log(error: unknown): void {
    this.#ports.log(error);
  }

  /** "Try again": repeats the request the server did not answer. */
  retry(): Promise<void> {
    switch (this.#state.unanswered) {
      case CLAIM_REQUEST:
        return this.#claim();
      case "show":
        return this.show();
      case null:
        throw new Error("no request to try again: the server answered the last one");
    }
  }

  /** "Try again" for the list. */
  retryList(): Promise<void> {
    return this.#list();
  }

  /** The screen closed: nobody listens any more, and a TV left unshown is let go as on ✕. */
  dispose(): void {
    this.#listeners.clear();
    this.close();
  }

  async #list(): Promise<void> {
    if (this.#state.listing) return;
    const closedSince = this.#closingCheck();
    this.#set({ listing: true, listUnanswered: false });
    try {
      const slideshows = await this.#ports.api.listSlideshows();
      if (closedSince()) return;
      const kept = slideshows.some(({ id }) => id === this.#state.selected);
      const wanted = slideshows.find(({ id }) => id === this.openedFrom) ?? slideshows[0];
      this.#set({
        slideshows,
        listing: false,
        selected: kept ? this.#state.selected : (wanted?.id ?? null),
      });
    } catch (error) {
      const unanswered = error instanceof ServerLibraryUnavailableError;
      if (!closedSince()) this.#set({ listing: false, listUnanswered: unanswered });
      if (!unanswered) this.#ports.onError(error);
    }
  }

  /** Asked after each await, so a late answer cannot undo a close. */
  #closingCheck(): () => boolean {
    const closings = this.#closings;
    return () => closings !== this.#closings;
  }

  #disconnect(secret: string): void {
    this.#ports.api.disconnect(secret).catch((error: unknown) => this.#ports.log(error));
  }

  async #request(request: TvRequest, call: (closedSince: () => boolean) => Promise<void>) {
    if (this.#state.pending !== null) return;
    const closedSince = this.#closingCheck();
    this.#set({ pending: request, unanswered: null });
    try {
      await call(closedSince);
      if (!closedSince()) this.#set({ pending: null });
    } catch (error) {
      if (closedSince()) {
        if (!(error instanceof ServerLibraryUnavailableError)) this.#ports.onError(error);
        return;
      }
      this.#set({ pending: null });
      if (error instanceof ServerLibraryUnavailableError) {
        this.#set({ unanswered: request });
        return;
      }
      this.#ports.onError(error);
    }
  }

  #set(change: Partial<TvSessionState>): void {
    this.#state = { ...this.#state, ...change };
    for (const listener of this.#listeners) listener(this.#state);
  }
}
