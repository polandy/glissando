import type { IncomingMessage, ServerResponse } from "node:http";
import { pipeline } from "node:stream/promises";
import { collectBody, DRAIN_BUDGET_BYTES } from "./collect-body";
import type { LibraryHandler } from "./library-handler";
import {
  errorResponse,
  HTTP_STATUS,
  isStreamedBody,
  maxBodyBytes,
  MUSIC_PATH,
  type RequestBody,
} from "./library-http";
import { redactShareTokens } from "./share-token";
import { pipeEventStream, type Repeat } from "./tv/event-stream";
import { redactTvSecrets } from "./tv/tv-redaction";
import { isStreamAnswer, isTvPath, type TvAnswer, type TvHandler } from "./tv/tv-routes";

export interface Handlers {
  readonly library: LibraryHandler;
  readonly tv: TvHandler;
  /** How to end each open event stream, which would otherwise hold the shutdown open. */
  readonly openStreams: Set<() => void>;
  /** Whether the database answers; behind `/healthz`. */
  readonly isHealthy: () => boolean;
}

const HEALTH_PATH = "/healthz";
/** The user a forward-auth proxy such as Authelia names; the server trusts the proxy (ADR-0063). */
const PROXY_USER_HEADER = "remote-user";
const SAFE_METHODS: ReadonlySet<string> = new Set(["GET", "HEAD", "OPTIONS"]);

export interface ServeDependencies {
  readonly repeatEvery: Repeat;
  /** Where a failed request is reported, one line per call. */
  readonly logError: (line: string) => void;
  /** Where a write by a signed-in user is noted, one line per call. */
  readonly log: (line: string) => void;
}

/** Every failure is logged and ends the connection; a rejection would stop the process. */
export async function serve(
  handlers: Handlers,
  { repeatEvery, logError, log }: ServeDependencies,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const method = request.method ?? "";
  const path = (request.url ?? "").split("?")[0] ?? "";
  const fail = (error: unknown) =>
    logError(`${method} ${redactTvSecrets(redactShareTokens(path))} failed: ${describe(error)}`);
  if (path === HEALTH_PATH) {
    response.writeHead(handlers.isHealthy() ? HTTP_STATUS.ok : HTTP_STATUS.serviceUnavailable, {});
    response.end();
    return;
  }
  const headers = singleValued(request.headers);
  const user = headers[PROXY_USER_HEADER];
  if (user !== undefined && !SAFE_METHODS.has(method)) {
    log(`${method} ${redactTvSecrets(redactShareTokens(path))} by ${JSON.stringify(user)}`);
  }
  let answer: TvAnswer;
  let closeAfter = false;
  let destroyAfter = false;
  try {
    const limit = maxBodyBytes(path);
    const handle = isTvPath(path) ? handlers.tv : handlers.library;
    if (isStreamedUpload(method, path)) {
      const upload = trackReading(request);
      answer = await handle({
        method,
        path,
        headers,
        body: { kind: "stream", chunks: upload.chunks, limit },
      });
      // What the route left unread is dropped, within the budget, so the answer reaches the client.
      destroyAfter = !(await upload.drain(DRAIN_BUDGET_BYTES));
      closeAfter = destroyAfter || answer.status === HTTP_STATUS.tooLarge;
    } else {
      const collected = await collectBody(request, limit);
      destroyAfter = collected.kind === "tooLargeUnread";
      const body: RequestBody =
        collected.kind === "tooLargeUnread" ? { kind: "tooLarge" } : collected;
      closeAfter = body.kind === "tooLarge";
      answer = await handle({ method, path, headers, body });
    }
  } catch (error) {
    fail(error);
    answer = errorResponse(
      HTTP_STATUS.internalError,
      "internalError",
      "the library service failed; its log says why",
    );
  }
  try {
    if (isStreamAnswer(answer)) {
      const end = pipeEventStream(answer, response, repeatEvery);
      if (end === null) return;
      handlers.openStreams.add(end);
      response.once("close", () => handlers.openStreams.delete(end));
      return;
    }
    const head = closeAfter ? { ...answer.headers, connection: "close" } : answer.headers;
    if (isStreamedBody(answer.body)) {
      const { readable, length } = answer.body;
      response.writeHead(answer.status, { ...head, "content-length": String(length) });
      // pipeline waits for drain on the socket and destroys both ends on a failure or a hang-up.
      await pipeline(readable, response).catch(fail);
      return;
    }
    response.writeHead(answer.status, head);
    // A body left unread past the drain budget would otherwise keep the socket open for the rest.
    response.end(answer.body, () => {
      if (destroyAfter) request.destroy();
    });
  } catch (error) {
    fail(error);
    response.destroy();
  }
}

/** Music is the one body too large to hold whole; its route reads the chunks as they come. */
function isStreamedUpload(method: string, path: string): boolean {
  return method === "POST" && path === MUSIC_PATH;
}

/** The request's chunks, noting whether they have all been read, and a way to drop the rest. */
function trackReading(chunks: AsyncIterable<Uint8Array>) {
  const reading = chunks[Symbol.asyncIterator]();
  let finished = false;
  return {
    chunks: {
      [Symbol.asyncIterator]: () => ({
        next: async () => {
          const next = await reading.next();
          finished = next.done === true;
          return next;
        },
      }),
    } as AsyncIterable<Uint8Array>,
    /** Reads and drops up to `budget` more bytes; true when the body then ended. */
    async drain(budget: number): Promise<boolean> {
      let dropped = 0;
      while (!finished && dropped <= budget) {
        const next = await reading.next();
        finished = next.done === true;
        dropped += next.done === true ? 0 : next.value.byteLength;
      }
      return finished;
    },
  };
}

function singleValued(
  headers: Readonly<Record<string, string | string[] | undefined>>,
): Record<string, string | undefined> {
  return Object.fromEntries(
    Object.entries(headers).map(([name, value]) => [
      name,
      Array.isArray(value) ? value.join(", ") : value,
    ]),
  );
}

function describe(error: unknown): string {
  return error instanceof Error ? (error.stack ?? error.message) : String(error);
}
