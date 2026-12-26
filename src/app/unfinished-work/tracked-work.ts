/** Work that says whether any of it runs, from the call that starts it until the last one ends. */
export class TrackedWork {
  readonly #listeners = new Set<() => void>();
  #running = 0;

  get busy(): boolean {
    return this.#running > 0;
  }

  /** Called at once and with every start and end; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    listener();
    return () => this.#listeners.delete(listener);
  }

  /** Runs `work`, settling as it does. */
  async during<Outcome>(work: () => Promise<Outcome>): Promise<Outcome> {
    this.#count(1);
    try {
      return await work();
    } finally {
      this.#count(-1);
    }
  }

  #count(change: 1 | -1): void {
    this.#running += change;
    for (const listener of this.#listeners) listener();
  }
}
