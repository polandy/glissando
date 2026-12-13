import { parseMusicBeats } from "../src/beats/music-beats-json";
import { MAX_MUSIC_BYTES } from "../src/import/music-limits";
import {
  musicLoudnessToJson,
  MusicLoudnessFormatError,
  parseMusicLoudness,
} from "../src/loudness/music-loudness-json";
import type { LibraryHandlerDependencies } from "./library-handler";
import {
  errorResponse,
  HTTP_STATUS,
  jsonResponse,
  MAX_DOCUMENT_BYTES,
  notFound,
  readJsonBody,
  type LibraryAnswer,
  type LibraryRequest,
  type LibraryResponse,
} from "./library-http";
import { musicFileResponse } from "./music-read";

/** Music named by no slideshow is deleted on the first upload after this long without one. */
const UNREFERENCED_MUSIC_GRACE_MS = 60 * 60 * 1000;

const CONTENT_TYPE = "content-type";
/** What a browser names a song file; anything else is refused rather than stored and served. */
const AUDIO_MEDIA_TYPES: ReadonlySet<string> = new Set([
  "audio/aac",
  "audio/flac",
  "audio/m4a",
  "audio/mp3",
  "audio/mp4",
  "audio/mpeg",
  "audio/ogg",
  "audio/opus",
  "audio/wav",
  "audio/wave",
  "audio/webm",
  "audio/x-flac",
  "audio/x-m4a",
  "audio/x-wav",
]);

class UploadTooLargeError extends Error {}

/** The chunks, failing with `UploadTooLargeError` once they pass `limit` bytes. */
async function* withinLimit(
  chunks: AsyncIterable<Uint8Array>,
  limit: number,
): AsyncGenerator<Uint8Array> {
  let length = 0;
  for await (const chunk of chunks) {
    length += chunk.byteLength;
    if (length > limit) throw new UploadTooLargeError();
    yield chunk;
  }
}

/** The routes under `/api/library/music`. */
export function musicRoutes({
  repository,
  musicFiles,
  now,
  newId,
  log,
}: LibraryHandlerDependencies) {
  /** Deletes each file no row names any more; a failure is logged, never the upload's. */
  const deleteUnnamedFiles = async (hashes: ReadonlySet<string>) => {
    for (const hash of hashes) {
      if (repository.countMusicWithHash(hash) > 0) continue;
      try {
        await musicFiles.delete(hash);
      } catch (error) {
        log(`music file ${hash} not deleted: ${String(error)}`);
      }
    }
  };

  const store = async (
    contentType: string,
    chunks: AsyncIterable<Uint8Array>,
    limit: number,
  ): Promise<LibraryResponse> => {
    let stored;
    try {
      stored = await musicFiles.write(withinLimit(chunks, limit));
    } catch (error) {
      if (error instanceof UploadTooLargeError) return tooLargeResponse();
      throw error;
    }
    const droppedHashes = new Set<string>();
    let response;
    try {
      response = repository.inTransaction(() => {
        const uploadedAt = now();
        const graceStart = uploadedAt - UNREFERENCED_MUSIC_GRACE_MS;
        for (const stale of repository.unreferencedMusicUploadedBefore(graceStart)) {
          const hash = repository.findMusic(stale)?.hash;
          repository.deleteMusic(stale);
          if (hash !== undefined) droppedHashes.add(hash);
        }
        // A save uploads its songs one by one before naming them, so each upload restarts the rest's grace.
        for (const pending of repository.unreferencedMusicUploadedBefore(uploadedAt + 1)) {
          repository.restartMusicGrace(pending, uploadedAt);
        }
        const musicId = newId();
        repository.insertMusic({ id: musicId, contentType, ...stored, uploadedAt });
        return jsonResponse(HTTP_STATUS.created, { musicId });
      });
    } catch (error) {
      await deleteUnnamedFiles(new Set([stored.hash]));
      throw error;
    }
    await deleteUnnamedFiles(droppedHashes);
    return response;
  };
  return {
    upload(request: LibraryRequest): LibraryAnswer {
      const { body } = request;
      if (body.kind === "tooLarge") {
        return tooLargeResponse();
      }
      const contentType = request.headers[CONTENT_TYPE]?.trim();
      if (contentType === undefined || !isAudio(contentType)) {
        return notAudioResponse(contentType);
      }
      return body.kind === "stream"
        ? store(contentType, body.chunks, body.limit)
        : store(contentType, oneChunk(body.bytes), MAX_MUSIC_BYTES);
    },

    async read(id: string, request: LibraryRequest): Promise<LibraryResponse> {
      const music = repository.findMusic(id);
      return music === undefined ? notFound() : musicFileResponse(musicFiles, music, request);
    },

    readBeats(id: string): LibraryResponse {
      if (repository.findMusic(id) === undefined) {
        return notFound();
      }
      return jsonResponse(HTTP_STATUS.ok, { beats: repository.findMusicBeats(id) ?? null });
    },

    replaceBeats(id: string, request: LibraryRequest): LibraryResponse {
      const read = readJsonBody(
        request,
        `music beats are at most ${MAX_DOCUMENT_BYTES} bytes`,
        "invalidBeats",
      );
      if (read.kind === "refused") {
        return read.response;
      }
      const beats = parseMusicBeats(read.value);
      if (beats === undefined) {
        return errorResponse(HTTP_STATUS.badRequest, "invalidBeats", "no valid MusicBeats");
      }
      return repository.inTransaction(() => {
        if (repository.findMusic(id) === undefined) {
          return notFound();
        }
        repository.putMusicBeats(id, beats);
        return { status: HTTP_STATUS.noContent, headers: {}, body: "" };
      });
    },

    readLoudness(id: string): LibraryResponse {
      if (repository.findMusic(id) === undefined) {
        return notFound();
      }
      const loudness = repository.findMusicLoudness(id);
      return jsonResponse(HTTP_STATUS.ok, {
        loudness: loudness === undefined ? null : musicLoudnessToJson(loudness),
      });
    },

    replaceLoudness(id: string, request: LibraryRequest): LibraryResponse {
      const read = readJsonBody(
        request,
        `music loudness is at most ${MAX_DOCUMENT_BYTES} bytes`,
        "invalidLoudness",
      );
      if (read.kind === "refused") {
        return read.response;
      }
      let loudness;
      try {
        loudness = parseMusicLoudness(read.value);
      } catch (error) {
        if (error instanceof MusicLoudnessFormatError) {
          return errorResponse(HTTP_STATUS.badRequest, "invalidLoudness", error.message);
        }
        throw error;
      }
      return repository.inTransaction(() => {
        if (repository.findMusic(id) === undefined) {
          return notFound();
        }
        repository.putMusicLoudness(id, loudness);
        return { status: HTTP_STATUS.noContent, headers: {}, body: "" };
      });
    },
  };
}

async function* oneChunk(bytes: Uint8Array): AsyncGenerator<Uint8Array> {
  yield bytes;
}

function tooLargeResponse(): LibraryResponse {
  return errorResponse(
    HTTP_STATUS.tooLarge,
    "tooLarge",
    `music is at most ${MAX_MUSIC_BYTES} bytes`,
  );
}

function notAudioResponse(contentType: string | undefined): LibraryResponse {
  return errorResponse(
    HTTP_STATUS.unsupportedMediaType,
    "notAudio",
    `Content-Type ${JSON.stringify(contentType ?? null)} is no supported audio type`,
  );
}

function isAudio(contentType: string): boolean {
  const mediaType = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  return AUDIO_MEDIA_TYPES.has(mediaType);
}
