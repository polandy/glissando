import type { LinkList, ListedLinkCopy } from "../../../server-library/http-link-list-client";
import { ServerLibraryUnavailableError } from "../../../server-library/server-library-client";
import type { LinkListApi } from "../link-list-session";

/** What the fake server's clock reads: links end before or after it. */
export const NOW = "2026-12-26T12:00:00.000Z";
/** Since when the fake server notes openings. */
export const RECORDED_SINCE = "2026-10-01T08:00:00.000Z";
/** A picture that needs no request. */
const ONE_PIXEL =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='44' height='44'%3E%3Crect width='44' height='44' fill='teal'/%3E%3C/svg%3E";

export function listedLink(
  id: string,
  {
    expiresAt = null,
    removedAt = null,
    ...more
  }: Partial<ListedLinkCopy> & { expiresAt?: string | null } = {},
): ListedLinkCopy {
  return {
    id,
    title: `Diashow ${id}`,
    pictureCount: 48,
    pictureBytes: 86_000_000,
    firstPictureUrl: ONE_PIXEL,
    share: { token: `token-of-${id}`, createdAt: "2026-12-03T09:30:00.000Z", expiresAt },
    lastOpenedAt: null,
    removedAt,
    ...more,
  };
}

export const LAKE = listedLink("lake", {
  title: "Sommer am See",
  lastOpenedAt: "2026-12-20T00:00:00.000Z",
});
export const AUTUMN = listedLink("autumn", {
  title: "Wanderung im Herbst",
  pictureCount: 112,
  pictureBytes: 214_000_000,
  expiresAt: "2027-01-24T09:30:00.000Z",
  removedAt: "2027-02-23T09:30:00.000Z",
});
export const GARDEN = listedLink("garden", {
  title: "Geburtstag im Garten",
  pictureCount: 31,
  pictureBytes: 52_000_000,
  expiresAt: "2026-12-02T09:30:00.000Z",
  removedAt: "2027-01-01T09:30:00.000Z",
});

/** The list on a server the test holds back, silences or makes refuse. */
export class FakeLinkListApi implements LinkListApi {
  links: ListedLinkCopy[];
  /** Fails every call with it. */
  failWith: Error | null = null;
  readonly unshared: string[] = [];
  readings = 0;
  #gate: Promise<void> = Promise.resolve();
  #calls: Promise<unknown>[] = [];

  constructor(links: readonly ListedLinkCopy[]) {
    this.links = [...links];
  }

  set down(down: boolean) {
    this.failWith = down ? new ServerLibraryUnavailableError("the library service") : null;
  }

  list(): Promise<LinkList> {
    this.readings += 1;
    // As the server had it when it was asked.
    const links = [...this.links];
    return this.#answer(() => ({ opensRecordedSince: RECORDED_SINCE, links }));
  }

  unshare(copyId: string): Promise<void> {
    return this.#answer(() => {
      this.unshared.push(copyId);
      this.links = this.links.filter(({ id }) => id !== copyId);
    });
  }

  /** Holds back every answer asked for from now until the returned function is called. */
  hold(): () => void {
    const gate = Promise.withResolvers<undefined>();
    this.#gate = gate.promise;
    return () => {
      this.#gate = Promise.resolve();
      gate.resolve(undefined);
    };
  }

  /** Resolves once every call made so far has its answer. */
  async settled(): Promise<void> {
    await Promise.allSettled(this.#calls);
  }

  #answer<Answer>(answer: () => Answer): Promise<Answer> {
    const result = this.#gate.then(() => {
      if (this.failWith !== null) throw this.failWith;
      return answer();
    });
    this.#calls.push(result);
    return result;
  }
}
