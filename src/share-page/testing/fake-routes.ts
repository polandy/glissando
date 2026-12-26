import type { Page, Route } from "playwright";

const LAST_REQUEST_PATH = "/fake-routes-last-request";
const LAST_REQUEST_PATTERN = `**${LAST_REQUEST_PATH}`;
const NO_CONTENT = 204;

/** The routes of one fake API, taken down only once no request of the page is still on its way. */
export class FakeRoutes {
  readonly #page: Page;
  readonly #patterns: string[] = [];
  readonly #answering = new Set<Promise<void>>();

  constructor(page: Page) {
    this.#page = page;
  }

  async answer(pattern: string, answer: (route: Route) => Promise<void>): Promise<void> {
    this.#patterns.push(pattern);
    await this.#page.route(pattern, (route) => {
      const done = answer(route).finally(() => this.#answering.delete(done));
      this.#answering.add(done);
      return done;
    });
  }

  /** The caller has closed the page's streams, and lets go of any answer it holds back. */
  async stop(): Promise<void> {
    await this.#requestsReported();
    await Promise.allSettled([...this.#answering]);
    for (const pattern of this.#patterns.splice(0)) await this.#page.unroute(pattern);
    await this.#page.unroute(LAST_REQUEST_PATTERN);
  }

  /** Firefox fails an unroute that meets an aborted request it has not reported; reports keep their order. */
  async #requestsReported(): Promise<void> {
    await this.#page.route(LAST_REQUEST_PATTERN, (route) =>
      route.fulfill({ status: NO_CONTENT, body: "" }),
    );
    await this.#page.evaluate(async (path) => {
      await fetch(path);
    }, LAST_REQUEST_PATH);
  }
}
