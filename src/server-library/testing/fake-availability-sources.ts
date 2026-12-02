import type { ImmichAvailabilityState } from "../../immich/immich-availability";

/** Immich's availability as a test publishes it, replayed on subscribe like the real one. */
export class FakeImmichAvailability {
  #state: ImmichAvailabilityState = { kind: "checking" };
  readonly #listeners = new Set<(state: ImmichAvailabilityState) => void>();

  subscribe(listener: (state: ImmichAvailabilityState) => void): () => void {
    this.#listeners.add(listener);
    listener(this.#state);
    return () => this.#listeners.delete(listener);
  }

  publish(state: ImmichAvailabilityState): void {
    this.#state = state;
    for (const listener of this.#listeners) listener(state);
  }

  get listenerCount(): number {
    return this.#listeners.size;
  }
}

type DiscoveryAnswer = boolean | Error;

/** Answers each discovery with the next queued answer, or holds it until the test resolves it. */
export class FakeDiscovery {
  readonly answers: DiscoveryAnswer[] = [];
  calls = 0;
  #held: Promise<DiscoveryAnswer> | null = null;

  hold(): (answer: DiscoveryAnswer) => void {
    const { promise, resolve } = Promise.withResolvers<DiscoveryAnswer>();
    this.#held = promise;
    return resolve;
  }

  readonly discover = async (): Promise<boolean> => {
    this.calls += 1;
    const held = this.#held;
    this.#held = null;
    const answer = held === null ? this.answers.shift() : await held;
    if (answer === undefined) throw new Error("the fake discovery has no answer left");
    if (answer instanceof Error) throw answer;
    return answer;
  };
}
