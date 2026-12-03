import { createHash } from "node:crypto";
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
  type LibraryRequest,
  type LibraryResponse,
} from "./library-http";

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

function fingerprintOf(bytes: Uint8Array) {
  return { hash: createHash("sha256").update(bytes).digest("hex"), size: bytes.byteLength };
}

/** The routes under `/api/library/music`. */
export function musicRoutes({ repository, now, newId }: LibraryHandlerDependencies) {
  return {
    upload(request: LibraryRequest): LibraryResponse {
      if (request.body.kind === "tooLarge") {
        return errorResponse(
          HTTP_STATUS.tooLarge,
          "tooLarge",
          `music is at most ${MAX_MUSIC_BYTES} bytes`,
        );
      }
      const contentType = request.headers[CONTENT_TYPE]?.trim();
      if (contentType === undefined || !isAudio(contentType)) {
        return errorResponse(
          HTTP_STATUS.unsupportedMediaType,
          "notAudio",
          `Content-Type ${JSON.stringify(contentType ?? null)} is no supported audio type`,
        );
      }
      const { bytes } = request.body;
      return repository.inTransaction(() => {
        const uploadedAt = now();
        const graceStart = uploadedAt - UNREFERENCED_MUSIC_GRACE_MS;
        for (const stale of repository.unreferencedMusicUploadedBefore(graceStart)) {
          repository.deleteMusic(stale);
        }
        // A save uploads its songs one by one before naming them, so each upload restarts the rest's grace.
        for (const pending of repository.unreferencedMusicUploadedBefore(uploadedAt + 1)) {
          repository.restartMusicGrace(pending, uploadedAt);
        }
        const musicId = newId();
        repository.insertMusic(
          { id: musicId, contentType, ...fingerprintOf(bytes), uploadedAt },
          bytes,
        );
        return jsonResponse(HTTP_STATUS.created, { musicId });
      });
    },

    read(id: string): LibraryResponse {
      const music = repository.findMusic(id);
      const bytes = repository.findMusicBytes(id);
      return music === undefined || bytes === undefined
        ? notFound()
        : { status: HTTP_STATUS.ok, headers: { [CONTENT_TYPE]: music.contentType }, body: bytes };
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

function isAudio(contentType: string): boolean {
  const mediaType = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  return AUDIO_MEDIA_TYPES.has(mediaType);
}
