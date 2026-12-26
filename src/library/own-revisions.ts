import type { StoredSlideshow } from "./stored-slideshow";

/** The revisions a store wrote itself, so an edit based on one goes on from its own later writes. */
export class OwnRevisions {
  readonly #next = new Map<string, Map<number, number>>();

  /** This store wrote `to` over `from` of slideshow `id`. */
  wrote(id: string, from: number, to: number): void {
    const written = this.#next.get(id) ?? new Map<number, number>();
    written.set(from, to);
    this.#next.set(id, written);
  }

  /** The newest revision this store reached from `base` with its own writes; a reread moves nothing. */
  latestFrom(id: string, base: number): number {
    const written = this.#next.get(id);
    let revision = base;
    for (let next = written?.get(revision); next !== undefined; next = written?.get(revision)) {
      revision = next;
    }
    return revision;
  }
}

/** A record stored before revisions were counted is revision 0. */
export function revisionOf(slideshow: StoredSlideshow): number {
  return slideshow.revision ?? 0;
}
