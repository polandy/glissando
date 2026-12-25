import type { RemoteApi } from "../../remote-page/remote-stream";
import type { Scheduler } from "../../ui-kit/scheduler";

/** A TV the app controls: the remote's secret, the code it was claimed by, what it shows. */
export interface HeldRemote {
  readonly secret: string;
  readonly tvCode: string;
  readonly slideshowId: string;
}

/** Keeps the remote's secret in memory only, never in the address or the history. */
export class TvRemoteHolder {
  #held: HeldRemote | null = null;

  hold(remote: HeldRemote): void {
    this.#held = remote;
  }

  heldFor(slideshowId: string): HeldRemote | null {
    return this.#held?.slideshowId === slideshowId ? this.#held : null;
  }

  /** The session of `secret` ended; a remote held since stays. */
  forget(secret: string): void {
    if (this.#held?.secret === secret) this.#held = null;
  }
}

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
