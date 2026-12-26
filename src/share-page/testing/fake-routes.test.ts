import type { Route } from "playwright";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BrowserCommandContext } from "vitest/node";
import {
  serveFakeRemoteApi,
  stopFakeRemoteApi,
} from "../../remote-page/testing/fake-remote-api-command";
import { serveFakeShareApi, stopFakeShareApi } from "./fake-share-api-command";
import { serveFakeTvApi, stopFakeTvApi } from "./fake-tv-api-command";
import { settleMicrotasks } from "../../testing/settle-microtasks";

interface StandInRoute {
  readonly pattern: string;
  readonly handler: (route: Route) => unknown;
}

const ORIGIN = "http://localhost";

/**
 * A page that holds back its report of a request until a later one is made, as Firefox may.
 * Stricter than Firefox: an unroute rejects while any request is unanswered, aborted or not.
 */
class StandInPage {
  readonly #routes: StandInRoute[] = [];
  readonly #undelivered: string[] = [];
  readonly #unanswered = new Set<string>();
  readonly answered: string[] = [];

  /** The browser holds a request for `path` that no handler has seen. */
  hold(path: string): void {
    this.#undelivered.push(path);
    this.#unanswered.add(path);
  }

  get routeCount(): number {
    return this.#routes.length;
  }

  route(pattern: string, handler: StandInRoute["handler"]): Promise<void> {
    this.#routes.unshift({ pattern, handler });
    return Promise.resolve();
  }

  unroute(pattern: string): Promise<void> {
    if (this.#unanswered.size > 0) return Promise.reject(new Error("NS_BINDING_ABORTED"));
    const index = this.#routes.findIndex((route) => route.pattern === pattern);
    if (index !== -1) this.#routes.splice(index, 1);
    return Promise.resolve();
  }

  evaluate<T>(run: (argument: T) => unknown, argument: T): Promise<unknown> {
    return Promise.resolve(run(argument));
  }

  /** What the page's own `fetch` does: answered once its handler fulfils it. */
  async fetch(path: string): Promise<void> {
    for (const held of this.#undelivered.splice(0)) void this.#deliver(held, settleMicrotasks());
    await this.#deliver(path, Promise.resolve());
  }

  async #deliver(path: string, answerable: Promise<void>): Promise<void> {
    const route = this.#routes.find(({ pattern }) => path.includes(pattern.replaceAll("*", "")));
    if (route === undefined) throw new Error(`no route for ${path}`);
    const answer = async () => {
      await answerable;
      this.#unanswered.delete(path);
      this.answered.push(path);
    };
    const request = { url: () => `${ORIGIN}${path}`, postDataJSON: () => ({ type: "pause" }) };
    await route.handler({ request: () => request, fulfill: answer, abort: answer } as never);
  }
}

const TOKEN = "token";
const SECRET = "secret";

/** The commands use no more of the context than these two. */
const contextOf = (page: StandInPage): BrowserCommandContext =>
  ({ page, sessionId: "session" }) as never;

const fakes = [
  {
    name: "share",
    paths: [`/s/${TOKEN}`, `/api/share/${TOKEN}`],
    serve: (context: BrowserCommandContext) =>
      serveFakeShareApi(context, {
        token: TOKEN,
        sharePage: "",
        mode: "shared",
        answer: {},
        pictures: [],
        songs: [],
      }),
    stop: (context: BrowserCommandContext) => stopFakeShareApi(context, TOKEN),
  },
  {
    name: "TV",
    paths: ["/tv", "/api/tv/sessions"],
    serve: (context: BrowserCommandContext) =>
      serveFakeTvApi(context, {
        sharePage: "",
        codes: ["KQMT"],
        answer: {},
        pictures: [],
        songs: [],
      }),
    stop: (context: BrowserCommandContext) => stopFakeTvApi(context),
  },
  {
    name: "remote",
    paths: [`/r/${SECRET}`, `/api/tv/remote/${SECRET}/command`],
    serve: (context: BrowserCommandContext) =>
      serveFakeRemoteApi(context, { secret: SECRET, remotePage: "", snapshot: {} }),
    stop: (context: BrowserCommandContext) => stopFakeRemoteApi(context, SECRET),
  },
];

describe("the fake APIs of the browser tests", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each(fakes.flatMap((fake) => fake.paths.map((path) => ({ ...fake, path }))))(
    "ends the $name fake only after answering $path, which no handler had seen yet",
    async ({ path, serve, stop }) => {
      const page = new StandInPage();
      vi.stubGlobal("fetch", (url: string) => page.fetch(url));
      const context = contextOf(page);
      await serve(context);
      page.hold(path);

      await stop(context);

      expect(page.answered).toContain(path);
      expect(page.routeCount).toBe(0);
    },
  );
});
