import { Readable } from "node:stream";
import {
  BODY_KIND,
  errorResponse,
  HTTP_STATUS,
  type ErrorCode,
  MAX_PICTURE_BYTES,
  notFound,
  type LibraryAnswer,
  type LibraryRequest,
  type LibraryResponse,
} from "./library-http";
import type { LibraryRepository } from "./library-repository";
import type { PictureFileStore, ReceivedPicture } from "./picture-files";

const GIB = 1024 * 1024 * 1024;
/** The most bytes all picture files of one slideshow may take together (ADR-0070). */
const SLIDESHOW_PICTURES_QUOTA_BYTES = 2 * GIB;
const JPEG_START: readonly number[] = [0xff, 0xd8, 0xff];
const JPEG_TYPE = "image/jpeg" as const;
/** A file is named by its hash, so its bytes never change; only the signed-in user reads it. */
const IMMUTABLE_PRIVATE = "private, max-age=31536000, immutable";
const HEAD = "HEAD" as const;
const HASH_MISMATCH = "hashMismatch" as const satisfies ErrorCode;
const TOO_LARGE = "tooLarge" as const satisfies ErrorCode;

class PictureTooLargeError extends Error {}
class NotAJpegError extends Error {}

/** The chunks, failing once they pass `limit` bytes or do not start like a JPEG. */
async function* checkedJpeg(
  chunks: AsyncIterable<Uint8Array>,
  limit: number,
): AsyncGenerator<Uint8Array> {
  let length = 0;
  let matched = 0;
  for await (const chunk of chunks) {
    length += chunk.byteLength;
    if (length > limit) throw new PictureTooLargeError();
    for (const byte of chunk.subarray(0, JPEG_START.length - matched)) {
      if (byte !== JPEG_START[matched]) throw new NotAJpegError();
      matched += 1;
    }
    yield chunk;
  }
  if (matched < JPEG_START.length) throw new NotAJpegError();
}

async function* oneChunk(bytes: Uint8Array): AsyncGenerator<Uint8Array> {
  yield bytes;
}

const OUTCOME = {
  stored: "stored",
  alreadyThere: "alreadyThere",
  fileRestored: "fileRestored",
  slideshowGone: "slideshowGone",
  quotaExceeded: "quotaExceeded",
} as const;
type Outcome = (typeof OUTCOME)[keyof typeof OUTCOME];

interface PictureRouteDependencies {
  readonly repository: LibraryRepository;
  readonly pictureFiles: PictureFileStore;
  /** Milliseconds since the epoch. */
  readonly now: () => number;
}

/** The routes under `/api/library/slideshows/{id}/pictures/{sha256}` (ADR-0070). */
export function pictureRoutes({ repository, pictureFiles, now }: PictureRouteDependencies) {
  const record = (slideshowId: string, received: ReceivedPicture, fileThere: boolean): Outcome =>
    repository.inTransaction(() => {
      if (repository.findSlideshow(slideshowId) === undefined) return OUTCOME.slideshowGone;
      if (repository.findPicture(slideshowId, received.hash) !== undefined) {
        // A row whose file a crash or a restore lost or cut short gets the file again.
        return fileThere ? OUTCOME.alreadyThere : OUTCOME.fileRestored;
      }
      const total = repository.pictureBytesOf(slideshowId) + received.size;
      if (total > SLIDESHOW_PICTURES_QUOTA_BYTES) return OUTCOME.quotaExceeded;
      const { hash: sha256, size: bytes } = received;
      repository.insertPicture({ slideshowId, sha256, bytes, createdAt: now() });
      return OUTCOME.stored;
    });

  const store = async (
    slideshowId: string,
    hash: string,
    chunks: AsyncIterable<Uint8Array>,
    limit: number,
  ): Promise<LibraryResponse> => {
    let received;
    try {
      received = await pictureFiles.receive(slideshowId, checkedJpeg(chunks, limit));
    } catch (error) {
      if (error instanceof PictureTooLargeError) return tooLargeResponse();
      if (error instanceof NotAJpegError) return notAJpegResponse();
      throw error;
    }
    if (received.hash !== hash) {
      await received.discard();
      return errorResponse(
        HTTP_STATUS.unprocessableContent,
        HASH_MISMATCH,
        `the body's SHA-256 is ${received.hash}, not ${hash}`,
      );
    }
    let outcome;
    try {
      const fileThere = (await pictureFiles.size(slideshowId, hash)) === received.size;
      outcome = record(slideshowId, received, fileThere);
    } catch (error) {
      await received.discard();
      throw error;
    }
    if (outcome !== OUTCOME.stored && outcome !== OUTCOME.fileRestored) {
      await received.discard();
      return refusal(outcome);
    }
    try {
      await received.keep();
    } catch (error) {
      if (outcome === OUTCOME.stored) repository.deletePicture(slideshowId, hash);
      throw error;
    }
    return { status: HTTP_STATUS.created, headers: {}, body: "" };
  };

  return {
    put(slideshowId: string, hash: string, request: LibraryRequest): LibraryAnswer {
      const { body } = request;
      if (body.kind === BODY_KIND.tooLarge) return tooLargeResponse();
      if (repository.findSlideshow(slideshowId) === undefined) return notFound();
      return body.kind === BODY_KIND.stream
        ? store(slideshowId, hash, body.chunks, body.limit)
        : store(slideshowId, hash, oneChunk(body.bytes), MAX_PICTURE_BYTES);
    },

    async read(slideshowId: string, hash: string, request: LibraryRequest) {
      const row = repository.findPicture(slideshowId, hash);
      if (row === undefined) return notFound();
      const length = await pictureFiles.size(slideshowId, hash);
      // A file cut short by a crash is not there; the next PUT replaces it.
      if (length !== row.bytes) return notFound();
      const headers = { "content-type": JPEG_TYPE, "cache-control": IMMUTABLE_PRIVATE };
      if (request.method === HEAD) {
        return {
          status: HTTP_STATUS.ok,
          headers: { ...headers, "content-length": String(length) },
          body: "",
        };
      }
      const chunks = await pictureFiles.read(slideshowId, hash);
      if (chunks === undefined) return notFound();
      return { status: HTTP_STATUS.ok, headers, body: { readable: Readable.from(chunks), length } };
    },
  };
}

function refusal(
  outcome: Exclude<Outcome, typeof OUTCOME.stored | typeof OUTCOME.fileRestored>,
): LibraryResponse {
  switch (outcome) {
    case OUTCOME.alreadyThere:
      return { status: HTTP_STATUS.ok, headers: {}, body: "" };
    case OUTCOME.slideshowGone:
      return notFound();
    case OUTCOME.quotaExceeded:
      return errorResponse(
        HTTP_STATUS.insufficientStorage,
        OUTCOME.quotaExceeded,
        `a slideshow's pictures take at most ${SLIDESHOW_PICTURES_QUOTA_BYTES} bytes together`,
      );
  }
}

function tooLargeResponse(): LibraryResponse {
  return errorResponse(
    HTTP_STATUS.tooLarge,
    TOO_LARGE,
    `a picture is at most ${MAX_PICTURE_BYTES} bytes`,
  );
}

function notAJpegResponse(): LibraryResponse {
  return errorResponse(HTTP_STATUS.badRequest, "notAJpeg", "the body does not start like a JPEG");
}
