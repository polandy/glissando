import {
  LIBRARY_API_VERSION,
  OLDEST_CLIENT_API_VERSION,
} from "../src/server-library/library-api-version";
import { focusRoutes } from "./focus-routes";
import type { LibraryRepository } from "./library-repository";
import {
  FOCUS_PATH_PART,
  HTTP_STATUS,
  jsonResponse,
  LIBRARY_PATH,
  LINK_COPIES_PATH,
  MUSIC_PATH,
  notFound,
  PICTURES_PATH_PART,
  segmentsUnder,
  SHARE_PATH,
  SHARE_PICTURE_CHECK_PATH,
  SLIDESHOWS_PATH,
  type LibraryAnswer,
  type LibraryRequest,
  type LibraryResponse,
} from "./library-http";
import { linkCopyRoutes } from "./link-copy-routes";
import { isMusicHash, type MusicFileStore } from "./music-files";
import { musicRoutes } from "./music-routes";
import type { PictureFileStore } from "./picture-files";
import { pictureRoutes } from "./picture-routes";
import { shareRoutes } from "./share-routes";
import { redactShareTokens, type RandomBytes } from "./share-token";
import { slideshowRoutes } from "./slideshow-routes";

export interface LibraryHandlerDependencies {
  readonly repository: LibraryRepository;
  /** Where the music files live (`server/music-files.ts`). */
  readonly musicFiles: MusicFileStore;
  /** Where the picture files slideshows keep for a link live (`server/picture-files.ts`). */
  readonly pictureFiles: PictureFileStore;
  /** Milliseconds since the epoch. */
  readonly now: () => number;
  /** A new, unique id for a slideshow or music. */
  readonly newId: () => string;
  /** The source of share tokens (`server/share-token.ts`). */
  readonly randomBytes: RandomBytes;
  /** One line per request, never with a share token. */
  readonly log: (line: string) => void;
}

export type LibraryHandler = (request: LibraryRequest) => LibraryAnswer;

/** The handler of each method a path answers. */
type MethodRoutes = Readonly<Partial<Record<string, LibraryHandler>>>;

const DISCOVERY = {
  service: "glissando-library",
  apiVersion: LIBRARY_API_VERSION,
  minClient: OLDEST_CLIENT_API_VERSION,
} as const;

/** The library service: a request in, its response out (`docs/dev/SERVER_LIBRARY.md`). */
export function createLibraryHandler(dependencies: LibraryHandlerDependencies): LibraryHandler {
  const slideshows = slideshowRoutes(dependencies);
  const music = musicRoutes(dependencies);
  const share = shareRoutes(dependencies);
  const focus = focusRoutes(dependencies);
  const linkCopies = linkCopyRoutes(dependencies.repository);
  const pictures = pictureRoutes(dependencies);

  const discovery = () => jsonResponse(HTTP_STATUS.ok, DISCOVERY);
  const routesFor = (path: string): MethodRoutes => {
    if (path === LIBRARY_PATH) {
      return { GET: discovery };
    }
    if (path === SLIDESHOWS_PATH) {
      return { GET: slideshows.list, POST: slideshows.create };
    }
    if (path === LINK_COPIES_PATH) {
      return { GET: linkCopies.list };
    }
    if (path === MUSIC_PATH) {
      return { POST: music.upload };
    }
    const [slideshowId, slideshowPart, ...beyondSlideshow] = segmentsUnder(SLIDESHOWS_PATH, path);
    if (slideshowId !== undefined && slideshowPart === undefined) {
      return {
        GET: () => slideshows.read(slideshowId),
        PUT: (request) => slideshows.replace(slideshowId, request),
        DELETE: () => slideshows.remove(slideshowId),
      };
    }
    if (slideshowId !== undefined && slideshowPart === SHARE_PART && beyondSlideshow.length === 0) {
      return {
        POST: (request) => share.share(slideshowId, request),
        PUT: (request) => share.changeExpiry(slideshowId, request),
        DELETE: () => share.unshare(slideshowId),
      };
    }
    if (slideshowId !== undefined && slideshowPart === PICTURES_PATH_PART) {
      const [hash, ...rest] = beyondSlideshow;
      if (hash === undefined || !isMusicHash(hash) || rest.length > 0) return {};
      const read = (request: LibraryRequest) => pictures.read(slideshowId, hash, request);
      return {
        PUT: (request) => pictures.put(slideshowId, hash, request),
        GET: read,
        HEAD: read,
      };
    }
    if (slideshowId !== undefined && slideshowPart === FOCUS_PATH_PART) {
      if (beyondSlideshow.length === 0) {
        return { GET: () => focus.readAll(slideshowId) };
      }
      const [assetId, ...rest] = beyondSlideshow;
      if (assetId !== undefined && rest.length === 0) {
        return { PUT: (request) => focus.put(slideshowId, assetId, request) };
      }
    }
    const [musicId, musicPart, ...beyondMusic] = segmentsUnder(MUSIC_PATH, path);
    if (musicId !== undefined && musicPart === undefined) {
      const read = (request: LibraryRequest) => music.read(musicId, request);
      return { GET: read, HEAD: read };
    }
    if (musicId !== undefined && musicPart === BEATS_PART && beyondMusic.length === 0) {
      return {
        GET: () => music.readBeats(musicId),
        PUT: (request) => music.replaceBeats(musicId, request),
      };
    }
    if (musicId !== undefined && musicPart === LOUDNESS_PART && beyondMusic.length === 0) {
      return {
        GET: () => music.readLoudness(musicId),
        PUT: (request) => music.replaceLoudness(musicId, request),
      };
    }
    const [token, sharePart, songPosition, ...beyondShare] = segmentsUnder(SHARE_PATH, path);
    if (token !== undefined && sharePart === undefined) {
      return { GET: () => share.document(token) };
    }
    if (token !== undefined && sharePart === SONGS_PART && songPosition !== undefined) {
      if (beyondShare.length > 0) return {};
      const song = (request: LibraryRequest) => share.song(token, songPosition, request);
      return { GET: song, HEAD: song };
    }
    const [checkedToken, picturePosition, ...beyondCheck] = segmentsUnder(
      SHARE_PICTURE_CHECK_PATH,
      path,
    );
    if (checkedToken !== undefined && picturePosition !== undefined && beyondCheck.length === 0) {
      return { GET: () => share.pictureCheck(checkedToken, picturePosition) };
    }
    return {};
  };

  return (request) => {
    const routes = routesFor(request.path);
    // Own keys only: a method named like an Object.prototype member is no route.
    const chosen = Object.hasOwn(routes, request.method) ? routes[request.method] : undefined;
    const answer = chosen ? chosen(request) : notFound();
    const logged = (response: LibraryResponse) => {
      dependencies.log(`${request.method} ${redactShareTokens(request.path)} ${response.status}`);
      return response;
    };
    return answer instanceof Promise ? answer.then(logged) : logged(answer);
  };
}

const SHARE_PART = "share";
const BEATS_PART = "beats";
const LOUDNESS_PART = "loudness";
const SONGS_PART = "songs";
