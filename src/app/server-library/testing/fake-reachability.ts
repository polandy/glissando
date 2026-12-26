import type { Reachability } from "../server-reachability";

/** A Glissando server whose reach the test decides. */
export class FakeReachability implements Reachability {
  readonly #listeners = new Set<(reachable: boolean) => void>();
  #reachable: boolean;

  constructor(reachable = true) {
    this.#reachable = reachable;
  }

  subscribe(listener: (reachable: boolean) => void): () => void {
    this.#listeners.add(listener);
    listener(this.#reachable);
    return () => this.#listeners.delete(listener);
  }

  set(reachable: boolean): void {
    this.#reachable = reachable;
    for (const listener of this.#listeners) listener(reachable);
  }
}
