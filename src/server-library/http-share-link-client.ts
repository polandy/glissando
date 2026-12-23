import {
  check,
  HTTP_METHOD,
  HTTP_NOT_FOUND,
  jsonBody,
  type LibraryRequests,
  libraryRequests,
  type LibraryRequestsOptions,
  slideshowPath,
} from "./http-library-requests";
import type { ShareLink } from "./server-library-client";
import { field, readShareLink, refusal } from "./server-library-wire-values";

const SHARE_WIRE = {
  /** A slideshow's field for its link. */
  field: "share",
  /** The 404 code of a link that is already off. */
  alreadyOff: "notShared",
} as const;

/** A slideshow's link over the private share route (share_link/HTTP_API.md, Private). */
export class HttpShareLinkClient {
  readonly #requests: LibraryRequests;

  constructor(options: LibraryRequestsOptions) {
    this.#requests = libraryRequests(options);
  }

  /** The slideshow's link; null while it is not shared. */
  async shareOf(id: string): Promise<ShareLink | null> {
    const path = slideshowPath(id);
    const share = field(await this.#requests.json(HTTP_METHOD.get, path), SHARE_WIRE.field, path);
    return share === null ? null : readShareLink(share, path);
  }

  /** Makes the slideshow's link, ending after `expiresInSeconds` if given, or answers the one it has. */
  async share(id: string, expiresInSeconds: number | null = null): Promise<ShareLink> {
    const path = sharePath(id);
    const body = expiresInSeconds === null ? {} : { expiresInSeconds };
    return readShareLink(await this.#requests.json(HTTP_METHOD.post, path, jsonBody(body)), path);
  }

  /** Ends the slideshow's link `expiresInSeconds` from now, or never when that is null. */
  async changeExpiry(id: string, expiresInSeconds: number | null): Promise<ShareLink> {
    const path = sharePath(id);
    const body = jsonBody({ expiresInSeconds });
    return readShareLink(await this.#requests.json(HTTP_METHOD.put, path, body), path);
  }

  /** Deletes the slideshow's link; a link already off stays off. */
  async unshare(id: string): Promise<void> {
    const path = sharePath(id);
    const response = await this.#requests.send(HTTP_METHOD.delete, path);
    if (
      response.status === HTTP_NOT_FOUND &&
      (await refusal(response)).code === SHARE_WIRE.alreadyOff
    ) {
      return;
    }
    await check(HTTP_METHOD.delete, path, response);
  }
}

/** Where a slideshow's link is made, changed and turned off. */
function sharePath(id: string): string {
  return `${slideshowPath(id)}/share`;
}
