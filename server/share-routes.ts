import type { LibraryHandlerDependencies } from "./library-handler";
import type { LibraryRepository, SlideshowRecord } from "./library-repository";
import {
  errorResponse,
  HTTP_STATUS,
  jsonResponse,
  noContent,
  readJsonBody,
  MAX_DOCUMENT_BYTES,
  notFound,
  type LibraryAnswer,
  type LibraryRequest,
  type LibraryResponse,
} from "./library-http";
import type { MusicFileStore } from "./music-files";
import { musicFileResponse, type MusicReadRequest } from "./music-read";
import type { PictureFileStore } from "./picture-files";
import { shareDocumentOf } from "./share-document";
import { shareLinkJson } from "./share-link-json";
import { newShareToken } from "./share-token";
import { slideshowRemoval } from "./slideshow-removal";
import { withoutSongTags } from "./song-tags/without-song-tags";
import { SLIDESHOW_KIND } from "../src/server-library/slideshow-kind";
import { musicLoudnessToJson } from "../src/loudness/music-loudness-json";

/** What a recipient's browser may keep: a picture or a song, a day; the document never. */
const MEDIA_CACHE_CONTROL = "private, max-age=86400";
const DOCUMENT_CACHE_CONTROL = "no-store";
const CACHE_CONTROL = "cache-control";
const MS_PER_SECOND = 1000;
const MS_PER_DAY = 24 * 60 * 60 * MS_PER_SECOND;
/** The longest expiry a request may ask for: ten years. */
const MAX_EXPIRY_SECONDS = 10 * 365 * 24 * 60 * 60;
/** The header Caddy copies from the picture check into its request to Immich. */
const IMMICH_ASSET_HEADER = "x-glissando-immich-asset";
/** The header naming a stored picture's file, below `pictures/` in the data volume, to Caddy. */
const STORED_PICTURE_HEADER = "x-glissando-stored-picture" as const;
/** An Immich asset id, as immich-proxy.caddy allows it; nothing else may land in Immich's path. */
const IMMICH_ASSET_ID = /^[0-9a-fA-F-]{36}$/;
/** A position: a whole number from 0, written without leading zeros. */
const POSITION = /^(0|[1-9][0-9]*)$/;

const notShared = () =>
  errorResponse(HTTP_STATUS.notFound, "notShared", "no slideshow is shared by this link");

const noLink = () => errorResponse(HTTP_STATUS.notFound, "notShared", "the slideshow has no link");

const expired = () => errorResponse(HTTP_STATUS.notFound, "expired", "this link has expired");

/** The slideshow shared by `token`, or the 404 an unknown, turned-off or expired token answers. */
export function liveShare(
  repository: LibraryRepository,
  nowMs: number,
  token: string,
): { readonly record: SlideshowRecord } | { readonly refusal: LibraryResponse } {
  const record = repository.slideshowByShareToken(token);
  if (record === undefined) return { refusal: notShared() };
  const expiresAt = repository.shareOf(record.id)?.expiresAt;
  return expiresAt !== undefined && nowMs >= expiresAt ? { refusal: expired() } : { record };
}

/** The expiry a share request asks for: none, or seconds from now; else the response refusing it. */
function requestedExpiry(
  request: LibraryRequest,
  nowMs: number,
): { readonly expiresAt?: number } | { readonly refusal: LibraryResponse } {
  const body = readJsonBody(
    request,
    `a share request is at most ${MAX_DOCUMENT_BYTES} bytes`,
    "invalidExpiry",
  );
  if (body.kind === "refused") return { refusal: body.response };
  const { value } = body;
  const asked =
    typeof value === "object" && value !== null ? Reflect.get(value, "expiresInSeconds") : null;
  if (asked === undefined || asked === null) return {};
  return typeof asked === "number" &&
    Number.isSafeInteger(asked) &&
    asked > 0 &&
    asked <= MAX_EXPIRY_SECONDS
    ? { expiresAt: nowMs + asked * MS_PER_SECOND }
    : {
        refusal: errorResponse(
          HTTP_STATUS.badRequest,
          "invalidExpiry",
          "expiresInSeconds is a whole number of seconds, from 1 to ten years, or null",
        ),
      };
}

/** The item at `position` of `items`, if `position` names one. */
function at<Item>(items: readonly Item[], position: string): Item | undefined {
  return POSITION.test(position) ? items[Number(position)] : undefined;
}

/** The private routes under `/api/library/slideshows/{id}/share` and the public `/api/share/`. */
export function shareRoutes(dependencies: LibraryHandlerDependencies) {
  const { repository, musicFiles, pictureFiles, now, randomBytes, log } = dependencies;
  const removal = slideshowRemoval(dependencies);
  const untaggedSongs = withoutSongTags(musicFiles);
  const sharedBy = <Answer extends LibraryAnswer>(
    token: string,
    answer: (record: SlideshowRecord) => Answer,
  ) => {
    const live = liveShare(repository, now(), token);
    return "refusal" in live ? live.refusal : answer(live.record);
  };

  /** Best effort: a day that cannot be written does not keep the recipient from watching. */
  const noteOpened = (id: string): void => {
    const openedAt = now();
    try {
      repository.noteShareOpened(id, openedAt - (openedAt % MS_PER_DAY));
    } catch (error) {
      log(`the day a link was opened was not noted: ${String(error)}`);
    }
  };

  return {
    share(id: string, request: LibraryRequest): LibraryResponse {
      const expiry = requestedExpiry(request, now());
      if ("refusal" in expiry) return expiry.refusal;
      return repository.inTransaction(() => {
        if (repository.findSlideshow(id) === undefined) {
          return notFound();
        }
        const existing = repository.shareOf(id);
        if (existing !== undefined) {
          return jsonResponse(HTTP_STATUS.ok, shareLinkJson(existing));
        }
        const link = { token: newShareToken(randomBytes), createdAt: now(), ...expiry };
        repository.share(id, link);
        return jsonResponse(HTTP_STATUS.created, shareLinkJson(link));
      });
    },

    /** Gives the link a new end, also when it has expired; its token and creation date stay. */
    changeExpiry(id: string, request: LibraryRequest): LibraryResponse {
      const expiry = requestedExpiry(request, now());
      if ("refusal" in expiry) return expiry.refusal;
      return repository.inTransaction(() => {
        if (repository.findSlideshow(id) === undefined) {
          return notFound();
        }
        const link = repository.shareOf(id);
        if (link === undefined) {
          return noLink();
        }
        repository.changeShareExpiry(id, expiry.expiresAt);
        const { token, createdAt } = link;
        return jsonResponse(HTTP_STATUS.ok, shareLinkJson({ token, createdAt, ...expiry }));
      });
    },

    /** Turns the link off; a link copy exists only for its link, so it goes with it (ADR-0070). */
    unshare(id: string): LibraryAnswer {
      const { response, copyDeleted } = repository.inTransaction(() => {
        const record = repository.findSlideshow(id);
        if (record === undefined) return { response: notFound(), copyDeleted: false };
        if (repository.shareOf(id) === undefined) return { response: noLink(), copyDeleted: false };
        const isCopy = record.kind === SLIDESHOW_KIND.linkCopy;
        if (isCopy) removal.deleteRows(record);
        else repository.unshare(id);
        return { response: noContent(), copyDeleted: isCopy };
      });
      return copyDeleted ? removal.deletePictureFiles(id).then(() => response) : response;
    },

    document: (token: string): LibraryResponse =>
      sharedBy(token, (record) => {
        const answer = shareDocumentAnswer(repository, record);
        noteOpened(record.id);
        return answer;
      }),

    song: (token: string, position: string, request: MusicReadRequest): LibraryAnswer =>
      sharedBy(token, (record) =>
        shareSongAnswer(repository, untaggedSongs, record, position, request),
      ),

    pictureCheck: (token: string, position: string): LibraryAnswer =>
      sharedBy(token, (record) =>
        sharePictureCheckAnswer(repository, pictureFiles, record, position),
      ),
  };
}

/** A shown slideshow's document, as a recipient's page or a TV reads it. */
export function shareDocumentAnswer(
  repository: LibraryRepository,
  { revision, document: { slideshow } }: SlideshowRecord,
): LibraryResponse {
  return jsonResponse(
    HTTP_STATUS.ok,
    {
      revision,
      slideshow: shareDocumentOf(slideshow),
      beats: slideshow.songs.map((song) => repository.findMusicBeats(song.musicId) ?? null),
      loudness: slideshow.songs.map((song) => {
        const loudness = repository.findMusicLoudness(song.musicId);
        return loudness === undefined ? null : musicLoudnessToJson(loudness);
      }),
    },
    { [CACHE_CONTROL]: DOCUMENT_CACHE_CONTROL },
  );
}

/** Differs from the stored file's, whose tags a cache may still hold. */
const untaggedEtag = (hash: string): string => `"${hash}-untagged"`;

/** The song at `position` of a shown slideshow, whole or a range of it, from `untaggedSongs`. */
export async function shareSongAnswer(
  repository: LibraryRepository,
  untaggedSongs: MusicFileStore,
  { document }: SlideshowRecord,
  position: string,
  request: MusicReadRequest,
): Promise<LibraryResponse> {
  const song = at(document.slideshow.songs, position);
  const music = song === undefined ? undefined : repository.findMusic(song.musicId);
  if (music === undefined) {
    return errorResponse(HTTP_STATUS.notFound, "noSuchSong", "the slideshow has no such song");
  }
  const answer = await musicFileResponse(
    untaggedSongs,
    music,
    request,
    { [CACHE_CONTROL]: MEDIA_CACHE_CONTROL },
    untaggedEtag(music.hash),
  );
  return answer.status === HTTP_STATUS.notFound
    ? errorResponse(HTTP_STATUS.notFound, "noSuchSong", "the slideshow has no such song")
    : answer;
}

const noSuchPicture = () =>
  errorResponse(HTTP_STATUS.notFound, "noSuchPicture", "the slideshow has no such picture");

const pictureNamed = (header: string, name: string): LibraryResponse => ({
  status: HTTP_STATUS.ok,
  headers: { [header]: name },
  body: "",
});

/** Where Caddy gets the picture at `position`: Immich's preview (ADR-0025) or a stored file (ADR-0070). */
export function sharePictureCheckAnswer(
  repository: LibraryRepository,
  pictureFiles: PictureFileStore,
  { id, document }: SlideshowRecord,
  position: string,
): LibraryAnswer {
  const picture = at(document.slideshow.pictures, position);
  if (picture?.storedPicture !== undefined) {
    return storedPictureAnswer(repository, pictureFiles, id, picture.storedPicture.sha256);
  }
  const assetId = picture?.immichAssetId;
  return assetId === undefined || !IMMICH_ASSET_ID.test(assetId)
    ? noSuchPicture()
    : pictureNamed(IMMICH_ASSET_HEADER, assetId);
}

async function storedPictureAnswer(
  repository: LibraryRepository,
  pictureFiles: PictureFileStore,
  slideshowId: string,
  sha256: string,
): Promise<LibraryResponse> {
  const size = await pictureFiles.size(slideshowId, sha256);
  // A file cut short by a crash is not there.
  return size === undefined || size !== repository.findPicture(slideshowId, sha256)?.bytes
    ? noSuchPicture()
    : pictureNamed(STORED_PICTURE_HEADER, `${slideshowId}/${sha256}`);
}
