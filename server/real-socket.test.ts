import { createServer, type Server } from "node:http";
import { connect } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { MAX_FOCUS_BYTES, type LibraryRequest } from "./library-http";
import { serve, type Handlers } from "./serve";
import { createShutdown } from "./shutdown";
import { streamAnswer } from "./tv/event-stream";

const LOOPBACK = "127.0.0.1";
const FOCUS_PATH = "/api/library/slideshows/s1/focus/a1";
const STREAM_PATH = "/api/tv/sessions/stream";

let running: Server | undefined;
afterEach(async () => {
  const server = running;
  running = undefined;
  if (server?.listening) {
    server.closeAllConnections();
    await new Promise<undefined>((done) => server.close(() => done(undefined)));
  }
});

/** The real `serve` on a real loopback socket. */
async function listen(handlers: Partial<Handlers>) {
  const logged: string[] = [];
  const loggedFirst = Promise.withResolvers<undefined>();
  const all: Handlers = {
    library: () => ({ status: 204, headers: {}, body: "" }),
    tv: () => ({ status: 204, headers: {}, body: "" }),
    openStreams: new Set(),
    isHealthy: () => true,
    ...handlers,
  };
  const dependencies = {
    repeatEvery: () => () => {},
    logError: (line: string) => {
      logged.push(line);
      loggedFirst.resolve(undefined);
    },
    log: () => {},
  };
  const server = createServer((req, res) => void serve(all, dependencies, req, res));
  running = server;
  await new Promise<undefined>((done) => server.listen(0, LOOPBACK, () => done(undefined)));
  const address = server.address();
  if (typeof address !== "object" || address === null) throw new Error("no port bound");
  const { port } = address;
  return { server, port, all, logged, loggedFirst: loggedFirst.promise };
}

async function health(port: number): Promise<number> {
  const response = await fetch(`http://${LOOPBACK}:${port}/healthz`);
  await response.body?.cancel();
  return response.status;
}

describe("the server on a real socket", () => {
  it("drops a body whose client aborted mid-upload without calling the handler, and serves on", async () => {
    const handled: LibraryRequest[] = [];
    const { server, port, logged, loggedFirst } = await listen({
      library: (request) => {
        handled.push(request);
        return { status: 204, headers: {}, body: "" };
      },
    });
    const serverSideClosed = Promise.withResolvers<undefined>();
    server.once("connection", (socket) =>
      socket.once("close", () => serverSideClosed.resolve(undefined)),
    );
    const client = connect(port, LOOPBACK);
    await new Promise<undefined>((done) => client.once("connect", () => done(undefined)));
    const promised = MAX_FOCUS_BYTES;
    client.write(
      `PUT ${FOCUS_PATH} HTTP/1.1\r\nhost: x\r\ncontent-length: ${promised}\r\n\r\n` +
        "x".repeat(10),
    );

    client.destroy();
    await serverSideClosed.promise;
    await loggedFirst;

    expect(logged[0]).toContain(`PUT ${FOCUS_PATH} failed`);
    expect(handled).toEqual([]);
    expect(await health(port)).toBe(200);
  });

  it("ends an open event stream on shutdown, closes the server and exits cleanly", async () => {
    const opened = Promise.withResolvers<undefined>();
    const { server, port, all } = await listen({
      tv: () =>
        streamAnswer((sink) => {
          sink.send({ name: "hello", data: {} });
          opened.resolve(undefined);
          return () => {};
        }),
    });
    const exits: number[] = [];
    const exited = Promise.withResolvers<undefined>();
    let databaseClosed = false;
    const shutdown = createShutdown({
      closeServer: (done) => server.close(done),
      openStreams: all.openStreams,
      closeDatabase: () => (databaseClosed = true),
      exit: (status) => {
        exits.push(status);
        exited.resolve(undefined);
      },
      after: () => {},
      log: () => {},
    });
    const stream = await fetch(`http://${LOOPBACK}:${port}${STREAM_PATH}`);
    const reader = stream.body?.getReader();
    if (reader === undefined) throw new Error("the stream has no body");
    await opened.promise;
    const first = await reader.read();
    expect(new TextDecoder().decode(first.value)).toContain("event: hello");
    expect(all.openStreams.size).toBe(1);

    shutdown();
    expect((await reader.read()).done).toBe(true);
    await exited.promise;

    expect(exits).toEqual([0]);
    expect(databaseClosed).toBe(true);
    expect(all.openStreams.size).toBe(0);
  });
});
