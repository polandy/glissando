import type { Route } from "playwright";
import type { BrowserCommand } from "vitest/node";
import { FakeRoutes } from "./fake-routes.ts";
import type { FakeShareApi } from "./fake-share-api.ts";

/** Node's `Buffer`, which Playwright answers bytes with; the tsconfig carries no Node types. */
declare const Buffer: { from(base64: string, encoding: "base64"): Uint8Array };

/** The fake routes by token, so a second call for a token replaces its routes. */
const ROUTE_PATTERN = (token: string) => `**/api/share/${token}**`;
const PAGE_PATTERN = (token: string) => `**/s/${token}`;
const SERVICE_UNAVAILABLE = 503;
const NOT_FOUND = 404;
/** Names a token's fake in one browser session. */
const servedKey = (sessionId: string, token: string) => `${sessionId} ${token}`;
/** The held pictures; `released` tells whether one is still to be answered, false once the fake stopped. */
const holds = new Map<
  string,
  { readonly released: Promise<boolean>; readonly release: (answer: boolean) => void }
>();

/** Each browser session's routes by token. */
const served = new Map<string, FakeRoutes>();

/** Answers the share link and API via Playwright's routing, for the share page's browser test. */
export const serveFakeShareApi: BrowserCommand<[fake: FakeShareApi]> = async (context, fake) => {
  if (!("page" in context)) throw new Error("the fake share API needs the Playwright provider");
  const base = `/api/share/${fake.token}`;
  await stopFakeShareApi(context, fake.token);
  const routes = new FakeRoutes(context.page);
  served.set(servedKey(context.sessionId, fake.token), routes);
  await routes.answer(PAGE_PATTERN(fake.token), (route) =>
    route.fulfill({ body: fake.sharePage, contentType: "text/html; charset=utf-8" }),
  );
  const { promise: released, resolve: release } = Promise.withResolvers<boolean>();
  holds.set(servedKey(context.sessionId, fake.token), { released, release });
  const answer = async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    if (fake.mode === "unreachable") {
      await route.fulfill({ status: SERVICE_UNAVAILABLE, body: "" });
      return;
    }
    const notFound = (error: string) =>
      route.fulfill({ status: NOT_FOUND, json: { error, detail: path } });
    if (fake.mode === "gone") return notFound("notShared");
    if (fake.mode === "expired") return notFound("expired");
    if (path === base) return route.fulfill({ json: fake.answer });
    const picture = /\/\d+\/pictures\/(\d+)$/.exec(path);
    const song = /\/songs\/(\d+)$/.exec(path);
    if (picture && Number(picture[1]) === fake.gonePicture) return notFound("notShared");
    if (song && fake.goneSongs === true) return notFound("notShared");
    const medium = picture
      ? Number(picture[1]) === fake.missingPicture
        ? undefined
        : fake.pictures[Number(picture[1])]
      : song
        ? fake.songs[Number(song[1])]
        : undefined;
    if (medium === undefined) return notFound(picture ? "noSuchPicture" : "noSuchSong");
    if (picture && Number(picture[1]) === fake.heldPicture && !(await released)) return;
    return route.fulfill({
      body: Buffer.from(medium.base64, "base64"),
      contentType: medium.type,
    });
  };
  await routes.answer(ROUTE_PATTERN(fake.token), answer);
};

export const stopFakeShareApi: BrowserCommand<[token: string]> = async (context, token) => {
  const key = servedKey(context.sessionId, token);
  holds.get(key)?.release(false);
  holds.delete(key);
  await served.get(key)?.stop();
  served.delete(key);
};

export const releaseFakeSharePicture: BrowserCommand<[token: string]> = (context, token) => {
  const hold = holds.get(servedKey(context.sessionId, token));
  if (hold === undefined) throw new Error(`the fake share API serves no token ${token}`);
  hold.release(true);
};
