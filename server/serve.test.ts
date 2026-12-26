import type { IncomingMessage, ServerResponse } from "node:http";
import { describe, expect, it } from "vitest";
import { DRAIN_BUDGET_BYTES } from "./collect-body";
import { MAX_MUSIC_BYTES } from "../src/import/music-limits";
import { MAX_FOCUS_BYTES, type LibraryRequest } from "./library-http";
import { serve, type Handlers } from "./serve";
import { streamAnswer } from "./tv/event-stream";

const TV_PATH = "/api/tv/sessions";

function request(path: string): IncomingMessage {
  return Object.assign((async function* () {})(), {
    method: "GET",
    url: path,
    headers: {},
  }) as unknown as IncomingMessage;
}

/** A response whose `writeHead` throws, recording what the server did to the connection. */
function brokenResponse() {
  const seen = { destroyed: 0, ended: 0 };
  const response = {
    destroyed: false,
    writeHead: () => {
      throw new Error("headers already sent");
    },
    end: () => (seen.ended += 1),
    destroy: () => (seen.destroyed += 1),
    once: () => response,
  };
  return { response: response as unknown as ServerResponse, seen };
}

function handlers(answer: ReturnType<Handlers["tv"]>): Handlers {
  const answerWith = () => answer;
  return {
    library: answerWith as Handlers["library"],
    tv: answerWith,
    openStreams: new Set(),
    isHealthy: () => true,
  };
}

async function serveBroken(answer: ReturnType<Handlers["tv"]>) {
  const lines: string[] = [];
  const { response, seen } = brokenResponse();
  const dependencies = {
    repeatEvery: () => () => {},
    logError: (line: string) => lines.push(line),
    log: () => {},
  };
  await serve(handlers(answer), dependencies, request(TV_PATH), response);
  return { lines, seen };
}

const FOCUS_PATH = "/api/library/slideshows/s1/focus/a1";

/** A PUT whose body runs past the focus limit and the drain budget, recording `destroy`. */
function oversizedRequest() {
  const seen = { destroyed: 0 };
  async function* body() {
    yield new Uint8Array(MAX_FOCUS_BYTES + DRAIN_BUDGET_BYTES + 1);
    yield new Uint8Array(1);
  }
  const request = Object.assign(body(), {
    method: "PUT",
    url: FOCUS_PATH,
    headers: {},
    destroy: () => (seen.destroyed += 1),
  }) as unknown as IncomingMessage;
  return { request, seen };
}

/** A response recording its head and whether the socket was destroyed before it ended. */
function recordingResponse(request: { seen: { destroyed: number } }) {
  const written: { status?: number; headers?: Record<string, string>; destroyedAtEnd?: number } =
    {};
  const response = {
    writeHead: (status: number, headers: Record<string, string>) => {
      written.status = status;
      written.headers = headers;
    },
    end: (_body: string, finished: () => void) => {
      written.destroyedAtEnd = request.seen.destroyed;
      finished();
    },
  };
  return { response: response as unknown as ServerResponse, written };
}

describe("serve", () => {
  it("answers a body past the drain budget with 413, then destroys the socket", async () => {
    const oversized = oversizedRequest();
    const { response, written } = recordingResponse(oversized);
    const bodies: LibraryRequest["body"][] = [];
    const library = (request: LibraryRequest) => {
      bodies.push(request.body);
      return { status: 413, headers: {}, body: "" };
    };
    const all: Handlers = { library, tv: library, openStreams: new Set(), isHealthy: () => true };
    const dependencies = { repeatEvery: () => () => {}, logError: () => {}, log: () => {} };

    await serve(all, dependencies, oversized.request, response);

    expect(bodies).toEqual([{ kind: "tooLarge" }]);
    expect(written.status).toBe(413);
    expect(written.headers).toEqual({ connection: "close" });
    expect(written.destroyedAtEnd).toBe(0);
    expect(oversized.seen.destroyed).toBe(1);
  });

  it("hands the handler the path and, apart from it, the query", async () => {
    const { response } = recordingResponse(oversizedRequest());
    const targets: Pick<LibraryRequest, "path" | "query">[] = [];
    const library = ({ path, query }: LibraryRequest) => {
      targets.push({ path, query });
      return { status: 201, headers: {}, body: "" };
    };
    const all: Handlers = { library, tv: library, openStreams: new Set(), isHealthy: () => true };

    await serve(
      all,
      { repeatEvery: () => () => {}, logError: () => {}, log: () => {} },
      request("/api/library/slideshows?kind=linkCopy"),
      response,
    );

    expect(targets).toEqual([{ path: "/api/library/slideshows", query: "kind=linkCopy" }]);
  });

  it("logs a plain answer that cannot be written and closes the socket", async () => {
    const { lines, seen } = await serveBroken({ status: 200, headers: {}, body: "" });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain(`GET ${TV_PATH} failed`);
    expect(lines[0]).toContain("headers already sent");
    expect(seen.destroyed).toBe(1);
  });

  it("logs an event stream that cannot be opened and closes the socket", async () => {
    const { lines, seen } = await serveBroken(streamAnswer(() => () => {}));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("headers already sent");
    expect(seen.destroyed).toBe(1);
  });
});

describe("GET /healthz", () => {
  const healthStatus = async (isHealthy: () => boolean) => {
    const statuses: number[] = [];
    const response = {
      writeHead: (status: number) => statuses.push(status),
      end: () => undefined,
    } as unknown as ServerResponse;
    const never = () => {
      throw new Error("a health check reaches no route");
    };
    const all: Handlers = {
      library: never as Handlers["library"],
      tv: never,
      openStreams: new Set(),
      isHealthy,
    };
    const dependencies = { repeatEvery: () => () => {}, logError: () => {}, log: () => {} };
    await serve(all, dependencies, request("/healthz"), response);
    return statuses;
  };

  it("answers 200 while the database answers", async () => {
    expect(await healthStatus(() => true)).toEqual([200]);
  });

  it("answers 503 once the database does not", async () => {
    expect(await healthStatus(() => false)).toEqual([503]);
  });

  it("logs a write with the user the proxy names, and nothing else", async () => {
    const logged: string[] = [];
    const dependencies = {
      repeatEvery: () => () => {},
      logError: () => {},
      log: (l: string) => logged.push(l),
    };
    const send = (method: string, headers: Record<string, string>) =>
      serve(
        handlers({ status: 200, headers: {}, body: "" }),
        dependencies,
        Object.assign(request("/api/library/slideshows"), { method, headers }),
        { writeHead: () => {}, end: () => {}, once: () => {} } as unknown as ServerResponse,
      );

    await send("POST", { "remote-user": "alice" });
    await send("GET", { "remote-user": "alice" });
    await send("POST", {});

    expect(logged).toEqual(['POST /api/library/slideshows by "alice"']);
  });
});

const MUSIC_UPLOAD_PATH = "/api/library/music";

/** A request whose chunks are the given sizes; `read` counts the chunks handed out. */
function uploadRequest(sizes: readonly number[], path = MUSIC_UPLOAD_PATH, method = "POST") {
  const seen = { destroyed: 0, read: 0 };
  async function* body() {
    for (const size of sizes) {
      seen.read += 1;
      yield new Uint8Array(size);
    }
  }
  const request = Object.assign(body(), {
    method,
    url: path,
    headers: { "content-type": "audio/mp4" },
    destroy: () => (seen.destroyed += 1),
  }) as unknown as IncomingMessage;
  return { request, seen };
}

const quiet = { repeatEvery: () => () => {}, logError: () => {}, log: () => {} };

describe("serve, a streamed upload", () => {
  it("hands the music route the chunks and the limit, not the bytes", async () => {
    const upload = uploadRequest([3, 4]);
    const { response, written } = recordingResponse(upload);
    const bodies: LibraryRequest["body"][] = [];
    let readAtHandling = -1;
    const library = async (request: LibraryRequest) => {
      bodies.push(request.body);
      readAtHandling = upload.seen.read;
      return { status: 201, headers: {}, body: "" };
    };
    const all: Handlers = {
      library,
      tv: library as unknown as Handlers["tv"],
      openStreams: new Set(),
      isHealthy: () => true,
    };

    await serve(all, quiet, upload.request, response);

    expect(bodies).toEqual([{ kind: "stream", chunks: expect.anything(), limit: MAX_MUSIC_BYTES }]);
    expect(readAtHandling).toBe(0);
    expect(written.status).toBe(201);
    expect(upload.seen.destroyed).toBe(0);
  });

  it("hands the picture route the chunks and the 8 MiB limit", async () => {
    const path = `/api/library/slideshows/some-id/pictures/${"a".repeat(64)}`;
    const upload = uploadRequest([3], path, "PUT");
    const { response } = recordingResponse(upload);
    const bodies: LibraryRequest["body"][] = [];
    const library = async (request: LibraryRequest) => {
      bodies.push(request.body);
      return { status: 201, headers: {}, body: "" };
    };
    const all: Handlers = { ...handlers({ status: 404, headers: {}, body: "" }), library };

    await serve(all, quiet, upload.request, response);

    expect(bodies).toEqual([{ kind: "stream", chunks: expect.anything(), limit: 8 * 1024 * 1024 }]);
  });

  it("drops what an early answer left unread, then keeps the connection", async () => {
    const upload = uploadRequest([5, 5, 5]);
    const { response, written } = recordingResponse(upload);
    const library = () => ({ status: 415, headers: {}, body: "" });
    const all: Handlers = { library, tv: library, openStreams: new Set(), isHealthy: () => true };

    await serve(all, quiet, upload.request, response);

    expect(upload.seen.read).toBe(3);
    expect(written.headers).toEqual({});
    expect(upload.seen.destroyed).toBe(0);
  });

  it("answers 413 and destroys the socket when the unread rest passes the drain budget", async () => {
    const upload = uploadRequest([1, DRAIN_BUDGET_BYTES + 1, 1]);
    const { response, written } = recordingResponse(upload);
    const library = () => ({ status: 413, headers: {}, body: "" });
    const all: Handlers = { library, tv: library, openStreams: new Set(), isHealthy: () => true };

    await serve(all, quiet, upload.request, response);

    expect(written.status).toBe(413);
    expect(written.headers).toEqual({ connection: "close" });
    expect(written.destroyedAtEnd).toBe(0);
    expect(upload.seen.destroyed).toBe(1);
  });
});
