import { DocumentFormatError } from "../src/glissando-file/document-values";
import { readServerDocument, type ServerDocument } from "../src/server-library/server-document";
import { SLIDESHOW_KIND, type SlideshowKind } from "../src/server-library/slideshow-kind";
import type { LibraryHandlerDependencies } from "./library-handler";
import type { SlideshowRecord } from "./library-repository";
import { shareLinkJson } from "./share-routes";
import {
  errorResponse,
  HTTP_STATUS,
  jsonResponse,
  MAX_DOCUMENT_BYTES,
  notFound,
  readJsonBody,
  type ErrorCode,
  type LibraryAnswer,
  type LibraryRequest,
  type LibraryResponse,
} from "./library-http";

const FIRST_REVISION = 1;
const IF_MATCH = "if-match";
const KIND_PARAMETER = "kind";
const INVALID_DOCUMENT = "invalidDocument" as const satisfies ErrorCode;
const INVALID_KIND = "invalidKind" as const satisfies ErrorCode;
const MIXED_PICTURES = "mixedPictures" as const satisfies ErrorCode;
const MISSING_PICTURES = "missingPictures" as const satisfies ErrorCode;

/** A revision's entity tag, as `ETag` answers it and `If-Match` names it. */
const entityTag = (revision: number): string => `"${revision}"`;

const asVersion = ({ id, revision, document }: SlideshowRecord) => ({ id, revision, document });

/** The routes under `/api/library/slideshows`. */
export function slideshowRoutes({
  repository,
  pictureFiles,
  now,
  newId,
  log,
}: LibraryHandlerDependencies) {
  /** The rows are gone already; a file left behind is logged, never the deletion's failure. */
  const deletePictureFiles = async (id: string): Promise<LibraryResponse> => {
    try {
      await pictureFiles.deleteSlideshow(id);
    } catch (error) {
      log(`picture files of slideshow ${id} not deleted: ${String(error)}`);
    }
    return { status: HTTP_STATUS.noContent, headers: {}, body: "" };
  };

  const musicMissing = (document: ServerDocument): LibraryResponse | undefined => {
    const missing = document.slideshow.songs.find(
      (song) => repository.findMusic(song.musicId) === undefined,
    );
    return missing === undefined
      ? undefined
      : errorResponse(
          HTTP_STATUS.conflict,
          "musicMissing",
          `slideshow.songs musicId ${JSON.stringify(missing.musicId)} is no music on this server; upload it first`,
        );
  };

  /** 409 naming each hash of `document` that the slideshow `id` has no stored picture for. */
  const picturesMissing = (id: string, document: ServerDocument): LibraryResponse | undefined => {
    const named = new Set(
      document.slideshow.pictures.flatMap(({ storedPicture }) => storedPicture?.sha256 ?? []),
    );
    const missing = [...named].filter((hash) => repository.findPicture(id, hash) === undefined);
    return missing.length === 0
      ? undefined
      : errorResponse(
          HTTP_STATUS.conflict,
          MISSING_PICTURES,
          `${missing.length} pictures are not stored for this slideshow; upload them first`,
          { missing },
        );
  };

  /** Restarts grace of music no slideshow names; the sweep deletes it later, so undo finds it. */
  const releaseUnreferencedMusic = (before: ServerDocument, after?: ServerDocument): void => {
    const afterIds = new Set(after?.slideshow.songs.map((song) => song.musicId) ?? []);
    for (const { musicId } of before.slideshow.songs) {
      if (!afterIds.has(musicId) && !repository.isMusicReferenced(musicId)) {
        repository.restartMusicGrace(musicId, now());
      }
    }
  };

  /** Deletes the focus of pictures no slideshow names any more (ADR-0041); no grace period. */
  const releaseUnreferencedPictureFocus = (
    before: ServerDocument,
    after?: ServerDocument,
  ): void => {
    const afterIds = new Set(
      after?.slideshow.pictures.map((picture) => picture.immichAssetId) ?? [],
    );
    for (const { immichAssetId } of before.slideshow.pictures) {
      if (immichAssetId === undefined) continue;
      if (!afterIds.has(immichAssetId) && !repository.isPictureReferenced(immichAssetId)) {
        repository.deletePictureFocus(immichAssetId);
      }
    }
  };

  /** A slideshow as its GETs answer it: the version and its share link (SHARE_LINK.md). */
  const asListed = (record: SlideshowRecord) => ({
    ...asVersion(record),
    share: shareLinkJson(repository.shareOf(record.id)),
  });

  return {
    list: (): LibraryResponse =>
      jsonResponse(HTTP_STATUS.ok, { slideshows: repository.listSlideshows().map(asListed) }),

    read(id: string): LibraryResponse {
      const record = repository.findSlideshow(id);
      return record === undefined
        ? notFound()
        : jsonResponse(HTTP_STATUS.ok, asListed(record), { etag: entityTag(record.revision) });
    },

    create(request: LibraryRequest): LibraryResponse {
      const kind = requestedKind(request);
      if (kind === undefined) {
        return errorResponse(
          HTTP_STATUS.badRequest,
          INVALID_KIND,
          `${KIND_PARAMETER} is ${SLIDESHOW_KIND.linkCopy}, or left out for an ordinary slideshow`,
        );
      }
      const read = readDocument(request, kind);
      if (read.kind === "refused") {
        return read.response;
      }
      const { document } = read;
      return repository.inTransaction(() => {
        const id = newId();
        const missing = musicMissing(document) ?? picturesMissing(id, document);
        if (missing !== undefined) {
          return missing;
        }
        const revision = FIRST_REVISION;
        repository.insertSlideshow({ id, revision, createdAt: now(), kind, document });
        return jsonResponse(HTTP_STATUS.created, { id, revision: FIRST_REVISION });
      });
    },

    replace(id: string, request: LibraryRequest): LibraryResponse {
      const ifMatch = request.headers[IF_MATCH];
      if (ifMatch === undefined) {
        return errorResponse(
          HTTP_STATUS.preconditionRequired,
          "revisionRequired",
          `name the revision this edit is based on: If-Match: ${entityTag(FIRST_REVISION)}`,
        );
      }
      return repository.inTransaction(() => {
        const current = repository.findSlideshow(id);
        const read = readDocument(request, current?.kind ?? SLIDESHOW_KIND.slideshow);
        if (read.kind === "refused") {
          return read.response;
        }
        const { document } = read;
        if (current === undefined) {
          return notFound();
        }
        if (ifMatch !== entityTag(current.revision)) {
          return errorResponse(
            HTTP_STATUS.preconditionFailed,
            "revisionChanged",
            `the slideshow is at revision ${current.revision}, not ${ifMatch}`,
            { current: asVersion(current) },
          );
        }
        const missing = musicMissing(document) ?? picturesMissing(id, document);
        if (missing !== undefined) {
          return missing;
        }
        const revision = current.revision + 1;
        repository.updateSlideshow(id, revision, document);
        releaseUnreferencedMusic(current.document, document);
        releaseUnreferencedPictureFocus(current.document, document);
        return jsonResponse(HTTP_STATUS.ok, { revision });
      });
    },

    remove(id: string): LibraryAnswer {
      const deleted = repository.inTransaction(() => {
        const current = repository.findSlideshow(id);
        if (current === undefined) {
          return false;
        }
        repository.deleteSlideshow(id);
        releaseUnreferencedMusic(current.document);
        releaseUnreferencedPictureFocus(current.document);
        return true;
      });
      return deleted ? deletePictureFiles(id) : notFound();
    },
  };
}

type DocumentReading =
  | { readonly kind: "document"; readonly document: ServerDocument }
  | { readonly kind: "refused"; readonly response: LibraryResponse };

const refused = (response: LibraryResponse): DocumentReading => ({ kind: "refused", response });

/** The kind `POST` creates, or undefined when the query names none it knows. */
function requestedKind({ query }: LibraryRequest): SlideshowKind | undefined {
  const [kind, ...repeated] = new URLSearchParams(query).getAll(KIND_PARAMETER);
  if (kind === undefined) return SLIDESHOW_KIND.slideshow;
  return kind === SLIDESHOW_KIND.linkCopy && repeated.length === 0 ? kind : undefined;
}

/** 400 for the first picture whose source the slideshow's `kind` does not hold. */
function picturesMixed(kind: SlideshowKind, document: ServerDocument): LibraryResponse | undefined {
  const { pictures } = document.slideshow;
  const position = pictures.findIndex(
    ({ storedPicture }) => (storedPicture !== undefined) !== (kind === SLIDESHOW_KIND.linkCopy),
  );
  return position < 0
    ? undefined
    : errorResponse(
        HTTP_STATUS.badRequest,
        MIXED_PICTURES,
        `slideshow.pictures[${position}]: a link copy holds only storedPicture entries, an ordinary slideshow none`,
      );
}

/** The document of a request about a slideshow of `kind`, or the response refusing it. */
function readDocument(request: LibraryRequest, kind: SlideshowKind): DocumentReading {
  const read = readJsonBody(
    request,
    `a slideshow document is at most ${MAX_DOCUMENT_BYTES} bytes`,
    INVALID_DOCUMENT,
  );
  if (read.kind === "refused") {
    return refused(read.response);
  }
  try {
    const document = readServerDocument(read.value, kind);
    const mixed = picturesMixed(kind, document);
    return mixed === undefined ? { kind: "document", document } : refused(mixed);
  } catch (error) {
    if (error instanceof DocumentFormatError) {
      return refused(errorResponse(HTTP_STATUS.badRequest, INVALID_DOCUMENT, error.message));
    }
    throw error;
  }
}
