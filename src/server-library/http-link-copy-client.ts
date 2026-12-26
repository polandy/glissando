import {
  check,
  HTTP_METHOD,
  HTTP_NOT_FOUND,
  jsonBody,
  type LibraryRequests,
  libraryRequests,
  type LibraryRequestsOptions,
  slideshowPath,
  SLIDESHOWS_PATH,
} from "./http-library-requests";
import type { ServerDocument } from "./server-document";
import { CONTENT_TYPE, JSON_MEDIA_TYPE, revision, text } from "./server-library-wire-values";
import { SLIDESHOW_KIND } from "./slideshow-kind";

const LINK_COPIES_PATH = `${SLIDESHOWS_PATH}?kind=${SLIDESHOW_KIND.linkCopy}`;
const JPEG_MEDIA_TYPE = "image/jpeg" as const;

/** A link copy over the slideshow and picture routes (server_library/PICTURE_FILES.md). */
export class HttpLinkCopyClient {
  readonly #requests: LibraryRequests;

  constructor(options: LibraryRequestsOptions) {
    this.#requests = libraryRequests(options);
  }

  /** Creates a link copy and answers its id. */
  async create(document: ServerDocument): Promise<string> {
    const answer = await this.#requests.json(
      HTTP_METHOD.post,
      LINK_COPIES_PATH,
      jsonBody(document),
    );
    return text(answer, "id", LINK_COPIES_PATH);
  }

  /** The copy's current revision; rejects with `ServerLibraryNotFoundError` once it is gone. */
  async revisionOf(copyId: string): Promise<number> {
    const path = slideshowPath(copyId);
    return revision(await this.#requests.json(HTTP_METHOD.get, path), path);
  }

  /** Replaces the copy's document, whose pictures must all be stored. */
  async replace(copyId: string, current: number, document: ServerDocument): Promise<void> {
    await this.#requests.json(HTTP_METHOD.put, slideshowPath(copyId), {
      ...jsonBody(document),
      headers: { [CONTENT_TYPE]: JSON_MEDIA_TYPE, "if-match": `"${String(current)}"` },
    });
  }

  /** Deletes the copy with its pictures and its link; one already gone counts as deleted. */
  async remove(copyId: string): Promise<void> {
    const path = slideshowPath(copyId);
    const response = await this.#requests.send(HTTP_METHOD.delete, path);
    if (response.status !== HTTP_NOT_FOUND) await check(HTTP_METHOD.delete, path, response);
  }

  async hasPicture(copyId: string, sha256: string): Promise<boolean> {
    const path = picturePath(copyId, sha256);
    const response = await this.#requests.send(HTTP_METHOD.head, path);
    if (response.status === HTTP_NOT_FOUND) return false;
    await check(HTTP_METHOD.head, path, response);
    return true;
  }

  async putPicture(copyId: string, sha256: string, jpeg: Blob): Promise<void> {
    const path = picturePath(copyId, sha256);
    const response = await this.#requests.send(HTTP_METHOD.put, path, {
      body: jpeg,
      headers: { [CONTENT_TYPE]: JPEG_MEDIA_TYPE },
    });
    await check(HTTP_METHOD.put, path, response);
  }
}

function picturePath(copyId: string, sha256: string): string {
  return `${slideshowPath(copyId)}/pictures/${sha256}`;
}
