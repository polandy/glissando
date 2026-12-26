import {
  ServerLibraryNotFoundError,
  ServerLibraryRefusedError,
  ServerLibraryUnavailableError,
} from "./server-library-client";
import { CONTENT_TYPE, isJson, JSON_MEDIA_TYPE, refusal } from "./server-library-wire-values";

export const LIBRARY_PATH = "api/library";
export const SLIDESHOWS_PATH = `${LIBRARY_PATH}/slideshows`;
export const MUSIC_PATH = `${LIBRARY_PATH}/music`;
/** Under a slideshow's path: the stored focus of its pictures (ADR-0041). */
export const FOCUS_SUFFIX = "/focus";
export const HTTP_NOT_FOUND = 404;
const HTTP_SERVER_ERROR = 500;
/** The server answered, but has no room: a refusal, unlike every other 5xx. */
export const HTTP_INSUFFICIENT_STORAGE = 507;

export const HTTP_METHOD = {
  get: "GET",
  head: "HEAD",
  post: "POST",
  put: "PUT",
  delete: "DELETE",
} as const;

type HttpMethod = (typeof HTTP_METHOD)[keyof typeof HTTP_METHOD];

/** A redirect is the owner's forward auth asking for a new sign-in, never an answer. */
const REDIRECT_UNFOLLOWED = { redirect: "manual" } as const;

/** What an error message calls an answer's missing header. */
const MISSING_HEADER = { contentType: "no content type" } as const;

const REFUSED_CONTENT = { music: "music", focus: "focus", slideshow: "slideshow" } as const;

export interface LibraryRequestsOptions {
  /** Where the app is served, e.g. `new URL("./", location.href)`; the API is under it. */
  readonly appUrl: string | URL;
  readonly fetch: typeof fetch;
}

/** Requests to the self-hosted Glissando's `./api/library` route. */
export function libraryRequests({ appUrl, fetch }: LibraryRequestsOptions) {
  const base = new URL(appUrl);

  /** The answer whatever its status; no answer throws `ServerLibraryUnavailableError`. */
  const send = async (method: HttpMethod, path: string, init: RequestInit = {}) => {
    try {
      return await fetch(new URL(path, base).href, { ...init, method, ...REDIRECT_UNFOLLOWED });
    } catch (error) {
      // fetch rejects with a TypeError exactly when the network request itself fails.
      if (error instanceof TypeError) {
        throw new ServerLibraryUnavailableError(`${method} ${path}`, { cause: error });
      }
      throw error;
    }
  };

  /** The JSON of a successful answer; any other answer throws its typed error. */
  const json = async (method: HttpMethod, path: string, init?: RequestInit): Promise<unknown> => {
    const response = await send(method, path, init);
    await check(method, path, response);
    requireJson(method, path, response);
    return response.json();
  };

  return { json, send };
}

export type LibraryRequests = ReturnType<typeof libraryRequests>;

export function slideshowPath(id: string): string {
  return `${SLIDESHOWS_PATH}/${encodeURIComponent(id)}`;
}

/** A picture file of a link copy (server_library/PICTURE_FILES.md). */
export function picturePath(copyId: string, sha256: string): string {
  return `${slideshowPath(copyId)}/pictures/${sha256}`;
}

export function jsonBody(value: object): RequestInit {
  return { body: JSON.stringify(value), headers: { [CONTENT_TYPE]: JSON_MEDIA_TYPE } };
}

/** A 5xx, or status 0 (the forward auth's sign-in redirect), is the server out of reach. */
export function throwIfUnavailable(method: HttpMethod, path: string, response: Response): void {
  if (response.status === 0 || response.status >= HTTP_SERVER_ERROR) {
    throw new ServerLibraryUnavailableError(`${method} ${path} (${String(response.status)})`);
  }
}

export function requireJson(method: HttpMethod, path: string, response: Response): void {
  if (isJson(response)) return;
  throw new Error(
    `${method} ${path} answered ${response.headers.get(CONTENT_TYPE) ?? MISSING_HEADER.contentType}, ` +
      `not ${JSON_MEDIA_TYPE}; is the Glissando server's /api/library route pointing at its library service?`,
  );
}

/** Throws the typed error a failed answer stands for. */
export async function check(method: HttpMethod, path: string, response: Response): Promise<void> {
  if (response.ok) return;
  if (response.status !== HTTP_INSUFFICIENT_STORAGE) throwIfUnavailable(method, path, response);
  const request = `${method} ${path}`;
  if (response.status === HTTP_NOT_FOUND) throw new ServerLibraryNotFoundError(request);
  const { code, detail } = await refusal(response);
  const refused = path.startsWith(MUSIC_PATH)
    ? REFUSED_CONTENT.music
    : path.includes(FOCUS_SUFFIX)
      ? REFUSED_CONTENT.focus
      : REFUSED_CONTENT.slideshow;
  throw new ServerLibraryRefusedError(request, response.status, code, detail, refused);
}
