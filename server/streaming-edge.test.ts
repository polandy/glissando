import { createServer, type Server } from "node:http";
import { Readable } from "node:stream";
import { afterEach, describe, expect, it } from "vitest";
import { MUSIC_PATH, type LibraryRequest } from "./library-http";
import { serve, type Handlers } from "./serve";
import { streamAnswer } from "./tv/event-stream";

const LOOPBACK = "127.0.0.1";
const TV_STREAM_PATH = "/api/tv/sessions/stream";
const CHUNK_BYTES = 256 * 1024;
const CHUNKS = 16;
const KEEP_ALIVE = ": keep-alive\n\n";

let running: Server | undefined;
afterEach(async () => {
  const server = running;
  running = undefined;
  if (server?.listening) {
    server.closeAllConnections();
    await new Promise<undefined>((done) => server.close(() => done(undefined)));
  }
});

interface Tick {
  run?: () => void;
  /** Settles once an event stream is open and its keep-alive is registered. */
  readonly opened: PromiseWithResolvers<undefined>;
}

async function listen(handlers: Pick<Handlers, "library" | "tv">, tick: Partial<Tick>) {
  const all: Handlers = { ...handlers, openStreams: new Set(), isHealthy: () => true };
  const dependencies = {
    repeatEvery: (_everyMs: number, action: () => void) => {
      tick.run = action;
      tick.opened?.resolve(undefined);
      return () => {};
    },
    logError: () => {},
    log: () => {},
  };
  const server = createServer((req, res) => void serve(all, dependencies, req, res));
  running = server;
  await new Promise<undefined>((done) => server.listen(0, LOOPBACK, () => done(undefined)));
  const address = server.address();
  if (typeof address !== "object" || address === null) throw new Error("no port bound");
  return `http://${LOOPBACK}:${address.port}`;
}

function bodyOf(response: Response): ReadableStream<Uint8Array> {
  if (response.body === null) throw new Error("the response has no body");
  return response.body;
}

describe("streamed bodies on a real socket", () => {
  it("keeps an event stream alive while a large download is in flight", async () => {
    const gate = Promise.withResolvers<undefined>();
    async function* chunks() {
      for (let index = 0; index < CHUNKS; index += 1) {
        if (index === 1) await gate.promise;
        yield new Uint8Array(CHUNK_BYTES);
      }
    }
    const tick: Tick = { opened: Promise.withResolvers<undefined>() };
    const origin = await listen(
      {
        library: () => ({
          status: 200,
          headers: { "content-type": "audio/mp4" },
          body: { readable: Readable.from(chunks()), length: CHUNK_BYTES * CHUNKS },
        }),
        tv: () => streamAnswer(() => () => {}),
      },
      tick,
    );

    // Headers of an event stream go out with its first event, so this settles at the keep-alive.
    const events = fetch(`${origin}${TV_STREAM_PATH}`);
    const download = await fetch(`${origin}${MUSIC_PATH}/song`);
    const reader = bodyOf(download).getReader();
    expect(download.headers.get("content-length")).toBe(String(CHUNK_BYTES * CHUNKS));
    // The first chunk arrived; the rest waits on the gate, so the download is in flight.
    let received = (await reader.read()).value?.byteLength ?? 0;

    await tick.opened.promise;
    tick.run?.();
    const eventReader = bodyOf(await events).getReader();
    expect(new TextDecoder().decode((await eventReader.read()).value)).toBe(KEEP_ALIVE);

    gate.resolve(undefined);
    for (let next = await reader.read(); !next.done; next = await reader.read()) {
      received += next.value.byteLength;
    }
    expect(received).toBe(CHUNK_BYTES * CHUNKS);
  });

  it("answers 413 to a streamed upload past the limit and keeps serving", async () => {
    const seen: LibraryRequest["body"][] = [];
    const origin = await listen(
      {
        library: async (request) => {
          seen.push(request.body);
          if (request.body.kind !== "stream") throw new Error("not streamed");
          let total = 0;
          for await (const chunk of request.body.chunks) {
            total += chunk.byteLength;
            if (total > request.body.limit) break;
          }
          return { status: 413, headers: {}, body: "" };
        },
        tv: () => ({ status: 204, headers: {}, body: "" }),
      },
      {},
    );

    const response = await fetch(`${origin}${MUSIC_PATH}`, {
      method: "POST",
      headers: { "content-type": "audio/mp4" },
      body: new Uint8Array(CHUNK_BYTES),
    });

    expect(response.status).toBe(413);
    expect(seen[0]?.kind).toBe("stream");
  });
});
