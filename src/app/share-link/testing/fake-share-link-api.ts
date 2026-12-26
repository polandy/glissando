import {
  ServerLibraryNotFoundError,
  ServerLibraryUnavailableError,
  type ShareLink,
} from "../../../server-library/server-library-client";
import type { ShareLinkApi } from "../share-link-session";

/** The fake server's clock, which stands still. */
const SERVER_TIME = "2026-10-11T12:00:00.000Z";

/** `down` fails every call as a silent server does; `failWith` rejects every call with it. */
export class FakeShareLinkApi implements ShareLinkApi {
  shared: ShareLink | null;
  down = false;
  failWith: Error | null = null;
  readonly #slideshowId: string;
  #tokens = 0;
  #last: Promise<unknown> = Promise.resolve();
  #gate: Promise<void> = Promise.resolve();

  constructor(slideshowId: string, shared: ShareLink | null) {
    this.#slideshowId = slideshowId;
    this.shared = shared;
  }

  shareOf(slideshowId: string): Promise<ShareLink | null> {
    return this.#answer("GET", slideshowId, () => this.shared);
  }

  /** The `expiresInSeconds` of each creation, in order. */
  readonly expiries: (number | null)[] = [];

  share(slideshowId: string, expiresInSeconds: number | null): Promise<ShareLink> {
    return this.#answer("POST", slideshowId, () => {
      this.expiries.push(expiresInSeconds);
      this.#tokens += 1;
      this.shared ??= {
        token: `token-${String(this.#tokens)}`,
        createdAt: SERVER_TIME,
        expiresAt: endAfter(expiresInSeconds),
      };
      return this.shared;
    });
  }

  /** The `expiresInSeconds` of each change of the end date, in order. */
  readonly expiryChanges: (number | null)[] = [];

  changeExpiry(slideshowId: string, expiresInSeconds: number | null): Promise<ShareLink> {
    return this.#answer("PUT", slideshowId, () => {
      if (this.shared === null) throw new ServerLibraryNotFoundError(slideshowId);
      this.expiryChanges.push(expiresInSeconds);
      this.shared = { ...this.shared, expiresAt: endAfter(expiresInSeconds) };
      return this.shared;
    });
  }

  unshare(slideshowId: string): Promise<void> {
    return this.#answer("DELETE", slideshowId, () => {
      this.shared = null;
    });
  }

  /** Holds back every answer from now until the returned function is called. */
  hold(): () => void {
    const gate = Promise.withResolvers<undefined>();
    this.#gate = gate.promise;
    return () => gate.resolve(undefined);
  }

  /** Settles once the last call made has. */
  async settled(): Promise<void> {
    await this.#last.catch(() => undefined);
  }

  #answer<Answer>(method: string, slideshowId: string, answer: () => Answer): Promise<Answer> {
    const request = `${method} /api/library/slideshows/${slideshowId}/share`;
    const result = this.#gate.then(() => {
      if (slideshowId !== this.#slideshowId) throw new Error(`no slideshow "${slideshowId}"`);
      if (this.failWith !== null) throw this.failWith;
      if (this.down) throw new ServerLibraryUnavailableError(request);
      return answer();
    });
    this.#last = result;
    return result;
  }
}

function endAfter(seconds: number | null): string | null {
  return seconds === null ? null : new Date(Date.parse(SERVER_TIME) + seconds * 1000).toISOString();
}
