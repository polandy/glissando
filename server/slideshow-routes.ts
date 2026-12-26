import { DocumentFormatError } from "../src/glissando-file/document-values";
import { readServerDocument, type ServerDocument } from "../src/server-library/server-document";
import { SLIDESHOW_KIND, type SlideshowKind } from "../src/server-library/slideshow-kind";
import type { LibraryHandlerDependencies } from "./library-handler";
import type { SlideshowRecord } from "./library-repository";
import { shareLinkJson } from "./share-routes";
import { slideshowRemoval } from "./slideshow-removal";
import {
  errorResponse,
  HTTP_STATUS,
  jsonResponse,
  noContent,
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
export function slideshowRoutes(dependencies: LibraryHandlerDependencies) {
  const { repository, now, newId } = dependencies;
  const removal = slideshowRemoval(dependencies);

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

  /** A slideshow as its GETs answer it: the version and its share link (SHARE_LINK.md). */
  const asListed = (record: SlideshowRecord) => ({
    ...asVersion(record),
    share: shareLinkJson(repository.shareOf(record.id)),
  });

  /** The shared link copies, also those whose device forgot them (PICTURE_FILES.md, Link copies). */
  const sharedLinkCopies = () =>
    repository.listSlideshows(SLIDESHOW_KIND.linkCopy).flatMap(({ id, document }) => {
      const link = shareLinkJson(repository.shareOf(id));
      if (link === null) return [];
      const { createdAt, expiresAt } = link;
      return [{ id, title: document.slideshow.title, createdAt, expiresAt }];
    });

  return {
    list(request: LibraryRequest): LibraryResponse {
      const kind = requestedKind(request);
      if (kind === undefined) return invalidKind();
      return kind === SLIDESHOW_KIND.linkCopy
        ? jsonResponse(HTTP_STATUS.ok, { linkCopies: sharedLinkCopies() })
        : jsonResponse(HTTP_STATUS.ok, { slideshows: repository.listSlideshows().map(asListed) });
    },

    read(id: string): LibraryResponse {
      const record = repository.findSlideshow(id);
      return record === undefined
        ? notFound()
        : jsonResponse(HTTP_STATUS.ok, asListed(record), { etag: entityTag(record.revision) });
    },

    create(request: LibraryRequest): LibraryResponse {
      const kind = requestedKind(request);
      if (kind === undefined) {
        return invalidKind();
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
        if (current === undefined) {
          return notFound();
        }
        const read = readDocument(request, current.kind);
        if (read.kind === "refused") {
          return read.response;
        }
        const { document } = read;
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
        removal.releaseUnreferenced(current.document, document);
        return jsonResponse(HTTP_STATUS.ok, { revision });
      });
    },

    remove(id: string): LibraryAnswer {
      const deleted = repository.inTransaction(() => {
        const current = repository.findSlideshow(id);
        if (current === undefined) {
          return false;
        }
        removal.deleteRows(current);
        return true;
      });
      return deleted ? removal.deletePictureFiles(id).then(noContent) : notFound();
    },
  };
}

type DocumentReading =
  | { readonly kind: "document"; readonly document: ServerDocument }
  | { readonly kind: "refused"; readonly response: LibraryResponse };

const refused = (response: LibraryResponse): DocumentReading => ({ kind: "refused", response });

const invalidKind = () =>
  errorResponse(
    HTTP_STATUS.badRequest,
    INVALID_KIND,
    `${KIND_PARAMETER} is ${SLIDESHOW_KIND.linkCopy}, or left out for an ordinary slideshow`,
  );

/** The kind `POST` creates or `GET` lists, or undefined when the query names none it knows. */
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
