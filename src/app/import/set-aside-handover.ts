import type { LibraryStore } from "../../library/library-store";
import type { SetAsideGroup } from "./picture-culling";

export interface SetAsideHandoverPorts {
  readonly store: Pick<LibraryStore, "claimMedia" | "releaseClaim">;
  readonly newId: () => string;
  readonly now: () => Date;
  reportError(error: unknown): void;
}

interface HeldList {
  /** Spares the pictures' stored files from the clean-up while the list is held. */
  readonly claimId: string;
  readonly groups: readonly SetAsideGroup[];
  readonly takenOut: ReadonlySet<string>;
}

/**
 * The pictures an import set aside, per created slideshow, in memory: its screen offers them.
 * The promises never reject; failures go to `reportError`.
 */
export class SetAsideHandover {
  readonly #ports: SetAsideHandoverPorts;
  readonly #held = new Map<string, HeldList>();
  readonly #listeners = new Set<() => void>();

  constructor(ports: SetAsideHandoverPorts) {
    this.#ports = ports;
  }

  /** Offers the pictures at once; resolves once they are claimed. Unclaimed ones are not offered. */
  async keep(slideshowId: string, groups: readonly SetAsideGroup[]): Promise<void> {
    if (groups.length === 0) return;
    const claimId = this.#ports.newId();
    this.#hold(slideshowId, { claimId, groups, takenOut: new Set() });
    const startedAt = this.#ports.now();
    try {
      for (const { id } of groups.flatMap(({ pictures }) => pictures)) {
        await this.#ports.store.claimMedia(claimId, startedAt, id);
      }
    } catch (error) {
      this.#ports.reportError(error);
      await this.forget(slideshowId);
    }
  }

  /** The pictures still set aside, grouped as the import showed them. */
  groupsOf(slideshowId: string): readonly SetAsideGroup[] {
    const held = this.#held.get(slideshowId);
    if (held === undefined) return [];
    return held.groups
      .map((group) => ({
        ...group,
        pictures: group.pictures.filter(({ id }) => !held.takenOut.has(id)),
      }))
      .filter(({ pictures }) => pictures.length > 0);
  }

  /** The pictures leave the list; they stay claimed until it is forgotten. */
  takeOut(slideshowId: string, pictureIds: readonly string[]): void {
    this.#changeTakenOut(slideshowId, (takenOut) => [...takenOut, ...pictureIds]);
  }

  /** Undoes `takeOut`, each picture at its old place; nothing once the list is forgotten. */
  putBack(slideshowId: string, pictureIds: readonly string[]): void {
    this.#changeTakenOut(slideshowId, (takenOut) =>
      takenOut.filter((id) => !pictureIds.includes(id)),
    );
  }

  /** Drops the list and lets the clean-up delete the pictures no slideshow uses. */
  async forget(slideshowId: string): Promise<void> {
    const held = this.#held.get(slideshowId);
    if (held === undefined) return;
    this.#held.delete(slideshowId);
    this.#publish();
    try {
      await this.#ports.store.releaseClaim(held.claimId);
    } catch (error) {
      this.#ports.reportError(error);
    }
  }

  /** Called at once and with every change; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    listener();
    return () => this.#listeners.delete(listener);
  }

  #changeTakenOut(
    slideshowId: string,
    change: (takenOut: readonly string[]) => readonly string[],
  ): void {
    const held = this.#held.get(slideshowId);
    if (held === undefined) return;
    this.#hold(slideshowId, { ...held, takenOut: new Set(change([...held.takenOut])) });
  }

  #hold(slideshowId: string, held: HeldList): void {
    this.#held.set(slideshowId, held);
    this.#publish();
  }

  #publish(): void {
    for (const listener of this.#listeners) listener();
  }
}
