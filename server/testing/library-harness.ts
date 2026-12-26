import {
  SERVER_DOCUMENT_FORMAT_VERSION,
  type ServerDocument,
} from "../../src/server-library/server-document";
import { createLibraryHandler } from "../library-handler";
import {
  isStreamedBody,
  type LibraryAnswer,
  type LibraryRequest,
  type LibraryResponse,
} from "../library-http";
import { createMemoryRepository } from "../memory-repository";
import { createMemoryMusicFileStore } from "../music-files";
import { createMemoryPictureFileStore, type PictureFileStore } from "../picture-files";

/** The handler on an in-memory repository, a test-moved clock, sequential ids and bytes. */
export function libraryHarness(pictureFiles: PictureFileStore = createMemoryPictureFileStore()) {
  const repository = createMemoryRepository(START_TIME);
  const musicFiles = createMemoryMusicFileStore();
  const logged: string[] = [];
  let now = START_TIME;
  let ids = 0;
  let randomCalls = 0;
  const newId = () => `00000000-0000-4000-8000-${String(++ids).padStart(12, "0")}`;
  const handle = createLibraryHandler({
    repository,
    musicFiles,
    pictureFiles,
    now: () => now,
    newId,
    // Each call's bytes differ, so each token does.
    randomBytes: (count) => new Uint8Array(count).fill(++randomCalls),
    log: (line) => logged.push(line),
  });
  const send = (
    method: string,
    target: string,
    options: { body?: unknown; headers?: Record<string, string> } = {},
  ): TestResponse => {
    const [path = "", query = ""] = target.split("?");
    const bytes =
      options.body instanceof Uint8Array
        ? options.body
        : new TextEncoder().encode(options.body === undefined ? "" : JSON.stringify(options.body));
    return asTestResponse(
      settled(
        handle({
          method,
          path,
          query,
          headers: { "content-type": "application/json", ...options.headers },
          body: { kind: "received", bytes },
        }),
      ),
    );
  };
  /** Like `send`, for the routes that read or write a file; a streamed answer is read whole. */
  const sendLater = async (
    method: string,
    path: string,
    options: { body?: unknown; headers?: Record<string, string> } = {},
  ): Promise<TestResponse> => {
    const bytes =
      options.body instanceof Uint8Array
        ? options.body
        : new TextEncoder().encode(options.body === undefined ? "" : JSON.stringify(options.body));
    const answer = await handle({
      method,
      path,
      headers: { "content-type": "application/json", ...options.headers },
      body: { kind: "received", bytes },
    });
    return asTestResponse(await readWhole(answer));
  };
  return {
    repository,
    musicFiles,
    pictureFiles,
    logged,
    send,
    sendLater,
    handle: (request: LibraryRequest) => asTestResponse(settled(handle(request))),
    /** For a streamed upload, whose answer comes after its body. */
    handleStreamed: async (request: LibraryRequest) =>
      asTestResponse(await readWhole(await handle(request))),
    /** The raw answer, a streamed body unread. */
    handleRaw: (request: LibraryRequest) => Promise.resolve(handle(request)),
    now: () => now,
    advanceClock(milliseconds: number) {
      now += milliseconds;
    },
    /** Creates `document` and answers its id. */
    create(document: ServerDocument = sampleDocument()): string {
      const response = send("POST", "/api/library/slideshows", { body: document });
      if (response.status !== CREATED) {
        throw new Error(`creating failed: ${response.status} ${response.text}`);
      }
      return String(response.json["id"]);
    },
    /** Uploads a song through the route, whose clean-up runs, and answers its id. */
    async uploadMusicThroughRoute(
      bytes: Uint8Array = MUSIC_SAMPLE,
      contentType = "audio/mp4",
    ): Promise<string> {
      const response = await sendLater("POST", "/api/library/music", {
        body: bytes,
        headers: { "content-type": contentType },
      });
      return String(response.json["musicId"]);
    },
    /** Stores a song of bytes 1, 2, 3 directly, without the upload route, and answers its id. */
    uploadMusic(contentType = "audio/mp4"): string {
      const stored = musicFiles.putSync(MUSIC_SAMPLE);
      const id = newId();
      repository.insertMusic({ id, contentType, ...stored, uploadedAt: now });
      return id;
    },
  };
}

const MUSIC_SAMPLE = new Uint8Array([1, 2, 3]);
const START_TIME = Date.UTC(2026, 9, 1);
const CREATED = 201;

export interface TestResponse extends LibraryResponse {
  readonly text: string;
  readonly json: Record<string, unknown>;
}

/** A request with a received body is answered at once. */
function settled(answer: LibraryAnswer): LibraryResponse {
  if (answer instanceof Promise) {
    throw new Error("the answer is async; use handleStreamed");
  }
  return answer;
}

/** The response with a streamed body read into bytes. */
export async function readWhole(response: LibraryResponse): Promise<LibraryResponse> {
  if (!isStreamedBody(response.body)) return response;
  const bytes = new Uint8Array(response.body.length);
  let offset = 0;
  for await (const chunk of response.body.readable as AsyncIterable<Uint8Array>) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ...response, body: bytes };
}

function asTestResponse(response: LibraryResponse): TestResponse {
  if (isStreamedBody(response.body)) {
    throw new Error("a streamed body has no text");
  }
  const text =
    typeof response.body === "string" ? response.body : new TextDecoder().decode(response.body);
  const isJson = response.headers["content-type"] === "application/json";
  return { ...response, text, json: isJson ? (JSON.parse(text) as Record<string, unknown>) : {} };
}

export function sampleDocument(title = "Herbst in Wien", musicId?: string): ServerDocument {
  return {
    format: "glissando-server",
    formatVersion: SERVER_DOCUMENT_FORMAT_VERSION,
    slideshow: {
      title,
      createdAt: "2025-10-01T08:00:00.000Z",
      secondsPerPicture: 5,
      pictures: [
        {
          capturedAt: "2025-09-30T10:00:00Z",
          width: 1920,
          height: 1080,
          fileName: "a.jpg",
          immichAssetId: "0b5a7c3e-1f2d-4e6a-9b8c-7d6e5f4a3b2c",
          colours: { veil: "#404040", accent: "#C0C0C0" },
        },
      ],
      songs:
        musicId === undefined
          ? []
          : [{ musicId, fileName: "track.m4a", durationMs: 60000, mimeType: "audio/mp4" }],
    },
  };
}
