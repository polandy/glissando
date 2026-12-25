import type { ImportNote, LibraryStore } from "../../library/library-store";
import type { ClaimLocks, ReleaseLock } from "./claim-locks";

export interface IntakeClaimPorts {
  readonly store: Pick<LibraryStore, "claimMedia" | "noteImport" | "releaseClaim">;
  /** Null where the browser has no Web Locks. */
  readonly claimLocks: ClaimLocks | null;
  newId(): string;
  now(): Date;
  /** Records an error the user need not be told about. */
  log(error: unknown): void;
}

/** An intake's claim on the media it stores (ABANDONED_IMPORTS.md); once ended, a new one starts. */
export class IntakeClaim {
  readonly #ports: IntakeClaimPorts;
  #id: string;
  /** Set by the first claim; a claim that covers nothing is never recorded. */
  #startedAt: Date | null = null;
  /** Lets go of the lock of a claim that names its slideshow; null inside where it was refused. */
  #lock: Promise<ReleaseLock | null> | null = null;

  constructor(ports: IntakeClaimPorts) {
    this.#ports = ports;
    this.#id = ports.newId();
  }

  /** Spares `mediaId` from every tab's clean-up until the claim ends. */
  cover(mediaId: string): Promise<void> {
    this.#startedAt ??= this.#ports.now();
    return this.#ports.store.claimMedia(this.#id, this.#startedAt, mediaId);
  }

  /** Locked before it names the slideshow: a free lock then means a dead import. Never rejects. */
  async note(note: ImportNote): Promise<void> {
    const { store, claimLocks, log } = this.#ports;
    if (claimLocks === null || this.#startedAt === null) return;
    const id = this.#id;
    this.#lock ??= claimLocks.hold(id).catch((error: unknown) => {
      log(error);
      return null;
    });
    if ((await this.#lock) === null) return;
    try {
      await store.noteImport(id, note);
    } catch (error) {
      log(error);
    }
  }

  /** The lock goes after the record, so no tab takes an ended import for one cut off. */
  async end(): Promise<void> {
    const ended = this.#id;
    const lock = this.#lock;
    this.#id = this.#ports.newId();
    this.#startedAt = null;
    this.#lock = null;
    try {
      await this.#ports.store.releaseClaim(ended);
    } finally {
      await (
        await lock
      )?.();
    }
  }
}
