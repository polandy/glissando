import { libraryHarness, readWhole, sampleDocument } from "../../testing/library-harness";
import { isStreamedBody, type LibraryResponse } from "../../library-http";
import type { StreamEvent } from "../event-stream";
import { createTvHandler, isStreamAnswer, type TvAnswer } from "../tv-routes";
import { hubHarness, recordingSink } from "./tv-hub-harness";

export interface TestResponse extends LibraryResponse {
  readonly json: Record<string, unknown>;
}

/** The TV layer on in-memory repository and hub; every request's body is `{}` unless named. */
export function tvHarness() {
  const library = libraryHarness();
  const { hub, advanceClock } = hubHarness();
  const logged: string[] = [];
  const handle = createTvHandler({
    repository: library.repository,
    musicFiles: library.musicFiles,
    pictureFiles: library.pictureFiles,
    hub,
    now: library.now,
    log: (line) => logged.push(line),
  });
  const answerLater = (
    method: string,
    path: string,
    options: { body?: unknown; headers?: Record<string, string> } = {},
  ) =>
    handle({
      method,
      path,
      headers: { "content-type": "application/json", ...options.headers },
      body: {
        kind: "received",
        bytes: new TextEncoder().encode(JSON.stringify(options.body ?? {})),
      },
    });

  const plainAnswer = async (
    ...request: Parameters<typeof answerLater>
  ): Promise<LibraryResponse> => {
    const response = await answerLater(...request);
    if (isStreamAnswer(response)) throw new Error(`${request[1]} answered a stream`);
    return response;
  };

  /** For the routes that look at a file: the song and a stored picture's check. */
  const sendLater = async (...request: Parameters<typeof answerLater>): Promise<TestResponse> =>
    asTestResponse(await readWhole(await plainAnswer(...request)), request[1]);

  const answer = (...request: Parameters<typeof answerLater>): TvAnswer => {
    const response = answerLater(...request);
    if (response instanceof Promise) throw new Error(`${request[1]} answers later; use sendLater`);
    return response;
  };

  const send = (...request: Parameters<typeof answerLater>): TestResponse =>
    asTestResponse(answer(...request), request[1]);
  const asTestResponse = (response: TvAnswer, path: string): TestResponse => {
    if (isStreamAnswer(response)) throw new Error(`${path} answered a stream`);
    if (isStreamedBody(response.body)) throw new Error(`${path} answered a streamed body`);
    const text =
      typeof response.body === "string" ? response.body : new TextDecoder().decode(response.body);
    const isJson = response.headers["content-type"] === "application/json";
    return { ...response, json: isJson ? (JSON.parse(text) as Record<string, unknown>) : {} };
  };

  /** Opens the stream `path` answers and records its events. */
  const openStream = (path: string) => {
    const response = answer("GET", path);
    if (!isStreamAnswer(response)) throw new Error(`${path} answered ${response.status}`);
    const recording = recordingSink<StreamEvent>();
    const close = response.open(recording.sink);
    return { ...recording, response, close };
  };

  /** A slideshow in the library, with one song, and answers its id. */
  const createSlideshow = () => library.create(sampleDocument("Generated", library.uploadMusic()));

  /** A slideshow shared by link, and answers its token. */
  const shareSlideshow = () => {
    const id = createSlideshow();
    const shared = library.send("POST", `/api/library/slideshows/${id}/share`, { body: {} });
    return String(shared.json["token"]);
  };

  /** A way A session, claimed, so it has both a key and a secret. */
  const claimedSession = () => {
    const made = send("POST", "/api/tv/sessions");
    const tvKey = String(made.json["tvKey"]);
    const code = String(made.json["code"]);
    const claimed = send("POST", "/api/library/tv/claim", { body: { code } });
    return { tvKey, code, remoteSecret: String(claimed.json["remoteSecret"]) };
  };

  return {
    library,
    advanceClock,
    logged,
    handle,
    answer,
    send,
    sendLater,
    openStream,
    createSlideshow,
    shareSlideshow,
    claimedSession,
  };
}
