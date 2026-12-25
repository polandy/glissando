import type { RemoteApi } from "../../remote-page/remote-stream";
import type { Scheduler } from "../../ui-kit/scheduler";

/** A TV the app controls: the remote's secret, the code it was claimed by, what it shows. */
export interface HeldRemote {
  readonly secret: string;
  readonly tvCode: string;
  readonly slideshowId: string;
}

/** The part of `sessionStorage` the held remote is kept in. */
export type TabStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const STORAGE_KEY = "glissando.tvRemote";

/** Keeps the remote in the tab's storage, so a reload keeps it and closing the tab ends it. */
export class TvRemoteHolder {
  readonly #storage: TabStorage;
  readonly #log: (error: unknown) => void;
  readonly #listeners = new Set<(held: HeldRemote | null) => void>();
  #held: HeldRemote | null;

  constructor(storage: TabStorage, log: (error: unknown) => void) {
    this.#storage = storage;
    this.#log = log;
    this.#held = this.#read();
  }

  get held(): HeldRemote | null {
    return this.#held;
  }

  /** Called at once and with every change; returns the unsubscribe function. */
  subscribe(listener: (held: HeldRemote | null) => void): () => void {
    this.#listeners.add(listener);
    listener(this.#held);
    return () => this.#listeners.delete(listener);
  }

  hold(remote: HeldRemote): void {
    this.#keep(remote);
    this.#write(() => this.#storage.setItem(STORAGE_KEY, JSON.stringify(remote)));
  }

  heldFor(slideshowId: string): HeldRemote | null {
    return this.#held?.slideshowId === slideshowId ? this.#held : null;
  }

  /** The session of `secret` ended; a remote held since stays. */
  forget(secret: string): void {
    if (this.#held?.secret !== secret) return;
    this.#keep(null);
    this.#write(() => this.#storage.removeItem(STORAGE_KEY));
  }

  #keep(held: HeldRemote | null): void {
    this.#held = held;
    for (const listener of this.#listeners) listener(held);
  }

  /** A refused write only costs the remote a reload. */
  #write(write: () => void): void {
    try {
      write();
    } catch (error) {
      this.#log(error);
    }
  }

  #read(): HeldRemote | null {
    try {
      return heldRemote(JSON.parse(this.#storage.getItem(STORAGE_KEY) ?? "null"));
    } catch (error) {
      this.#log(error);
      return null;
    }
  }
}

/** The stored value as a remote; null for anything else. */
function heldRemote(value: unknown): HeldRemote | null {
  if (typeof value !== "object" || value === null) return null;
  const { secret, tvCode, slideshowId } = value as Record<string, unknown>; // cast: checked below
  return isFilled(secret) && isFilled(tvCode) && isFilled(slideshowId)
    ? { secret, tvCode, slideshowId }
    : null;
}

const isFilled = (value: unknown): value is string => typeof value === "string" && value !== "";

/** What the remote's screen needs of the app. */
export interface TvRemotes {
  readonly holder: TvRemoteHolder;
  readonly scheduler: Scheduler;
  connect(secret: string): RemoteApi;
  /** Milliseconds on a clock that never goes back. */
  now(): number;
  /** The phone's screen stays on until released, where the browser can. */
  keepScreenAwake(): { release(): void };
}
