import type { NetworkStatus } from "../../immich/immich-availability";
import {
  ServerLibraryIncompatibleError,
  ServerLibraryUnavailableError,
} from "../../server-library/server-library-client";
import type { Scheduler } from "../../ui-kit/scheduler";
import { inBackground } from "../errors/background";

/** How long after an answer, or the lack of one, the server is asked again. */
export const RECHECK_MS = 15_000;

/** Whether the Glissando server can be reached, told at once and on every change. */
export interface Reachability {
  subscribe(listener: (reachable: boolean) => void): () => void;
}

export interface ServerReachabilityPorts {
  readonly network: NetworkStatus;
  /** Rejects with `ServerLibraryUnavailableError` when the server does not answer. */
  probe(): Promise<unknown>;
  readonly scheduler: Scheduler;
  log(error: unknown): void;
}

/** Asks the server while somebody listens: at once, after each recheck and when back online. */
export class ServerReachability implements Reachability {
  readonly #ports: ServerReachabilityPorts;
  readonly #listeners = new Set<(reachable: boolean) => void>();
  #reachable = true;
  #stopWatching = () => {};
  #cancelRecheck = () => {};
  #asking: Promise<void> = Promise.resolve();
  /** Bumped by every probe and every stop, so only the latest probe's answer counts. */
  #generation = 0;

  constructor(ports: ServerReachabilityPorts) {
    this.#ports = ports;
  }

  subscribe(listener: (reachable: boolean) => void): () => void {
    this.#listeners.add(listener);
    if (this.#listeners.size === 1) this.#start();
    listener(this.#reachable);
    return () => {
      this.#listeners.delete(listener);
      if (this.#listeners.size === 0) this.#stop();
    };
  }

  /** Resolves once the latest probe has been answered. */
  settled(): Promise<void> {
    return this.#asking;
  }

  #start(): void {
    this.#stopWatching = this.#ports.network.onChange((online) => {
      if (online) this.#ask();
      else {
        this.#stopAsking();
        this.#publish(false);
      }
    });
    if (this.#ports.network.isOnline()) this.#ask();
    else this.#reachable = false;
  }

  #stop(): void {
    this.#stopWatching();
    this.#stopAsking();
  }

  #stopAsking(): void {
    this.#generation += 1;
    this.#cancelRecheck();
  }

  #ask(): void {
    this.#stopAsking();
    const generation = this.#generation;
    this.#asking = this.#probe().then((reachable) => {
      if (generation !== this.#generation) return;
      this.#publish(reachable);
      this.#cancelRecheck = this.#ports.scheduler.after(RECHECK_MS, () => this.#ask());
    });
    inBackground(this.#asking);
  }

  async #probe(): Promise<boolean> {
    try {
      await this.#ports.probe();
    } catch (error) {
      if (error instanceof ServerLibraryUnavailableError) return false;
      // A server that does not fit this app has answered.
      if (!(error instanceof ServerLibraryIncompatibleError)) this.#ports.log(error);
    }
    return true;
  }

  #publish(reachable: boolean): void {
    if (reachable === this.#reachable) return;
    this.#reachable = reachable;
    for (const listener of this.#listeners) listener(reachable);
  }
}
