import { ServerLibraryUnavailableError } from "../../server-library/server-library-client";
import { TOO_MANY_ATTEMPTS, TvRefusedError, type TvClient } from "../../server-library/tv-client";
import { isCompleteTvCode, normaliseTvCode } from "./tv-code";
import type { TvRemoteHolder } from "./tv-remote-holder";
import {
  CLAIM_REQUEST,
  CLOSED,
  NO_MATCH,
  TOO_MANY,
  type TvRequest,
  type TvSessionState,
  type TvSlideshowCard,
} from "./tv-session-state";
import { inBackground } from "../errors/background";

/** What the TV opens to pair (tv_remote/TV_PAGE.md). */
const TV_PATH = "/tv";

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
  readonly holder: Pick<TvRemoteHolder, "held" | "heldFor" | "hold" | "forget" | "subscribe">;
  /** Opens the remote's screen of the slideshow the TV shows. */
  openRemote(slideshowId: string): void;
  onError(error: unknown): void;
  /** A failure nobody waits on: a disconnect the server did not answer. */
  log(error: unknown): void;
}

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

  /** The code of the TV that shows this screen's slideshow, or null; told at once and on change. */
  subscribeRunning(listener: (tvCode: string | null) => void): () => void {
    return this.#ports.holder.subscribe(() => {
      const held = this.openedFrom === null ? null : this.#ports.holder.heldFor(this.openedFrom);
      listener(held?.tvCode ?? null);
    });
  }

  /** Opens the held TV's remote, else the sheet; a complete `code` connects at once. */
  open(code = ""): void {
    const from = this.openedFrom;
    const held = from === null ? null : this.#ports.holder.held;
    if (held !== null && held.slideshowId === from) {
      this.#ports.openRemote(from);
      return;
    }
    // A held TV is still connected, so another slideshow's screen starts at the choice.
    if (held !== null) {
      this.#remoteSecret = held.secret;
      this.#set({ ...CLOSED, step: "pick", connectedCode: held.tvCode });
      inBackground(this.#list());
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
          this.#ports.holder.forget(secret);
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
      if (closedSince()) {
        // A held TV outlives the sheet, so the holder must still learn what it shows now.
        if (this.#ports.holder.held?.secret === secret) {
          this.#ports.holder.hold({ secret, tvCode, slideshowId });
        }
        return;
      }
      this.#remoteSecret = null;
      this.#ports.holder.hold({ secret, tvCode, slideshowId });
      this.close();
      this.#ports.openRemote(slideshowId);
    });
  }

  /** "Disconnect": ends the TV's session, also a held one, and closes. */
  disconnect(): void {
    const secret = this.#remoteSecret;
    if (secret !== null && secret === this.#ports.holder.held?.secret) this.#endHeld(secret);
    this.close();
  }

  /** A TV nothing could control after closing is disconnected; a held one stays. */
  close(): void {
    this.#closings += 1;
    const secret = this.#remoteSecret;
    this.#remoteSecret = null;
    if (secret !== null && secret !== this.#ports.holder.held?.secret) this.#disconnect(secret);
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

  /** Forgotten only once the server has answered, so a lost request leaves the remote. */
  #endHeld(secret: string): void {
    this.#ports.api.disconnect(secret).then(
      () => this.#ports.holder.forget(secret),
      (error: unknown) => this.#ports.log(error),
    );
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
