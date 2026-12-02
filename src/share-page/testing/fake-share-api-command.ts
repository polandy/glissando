import type { Route } from "playwright";
import type { BrowserCommand } from "vitest/node";
import type { FakeShareApi } from "./fake-share-api.ts";

/** Node's `Buffer`, which Playwright answers bytes with; the tsconfig carries no Node types. */
declare const Buffer: { from(base64: string, encoding: "base64"): Uint8Array };

/** The fake routes by token, so a second call for a token replaces its routes. */
const ROUTE_PATTERN = (token: string) => `**/api/share/${token}**`;
const PAGE_PATTERN = (token: string) => `**/s/${token}`;
const SERVICE_UNAVAILABLE = 503;
const NOT_FOUND = 404;
/** Each browser session's held picture by token, answered once released. */
const holdKey = (sessionId: string, token: string) => `${sessionId} ${token}`;
/** `released` tells whether the picture is still to be answered, false once the fake stopped. */
const holds = new Map<
  string,
  { readonly released: Promise<boolean>; readonly release: (answer: boolean) => void }
>();

/** Each session's route handlers still answering, by token; stopping waits for them. */
const answering = new Map<string, Set<Promise<unknown>>>();

/** Answers the share link and API via Playwright's routing, for the share page's browser test. */
export const serveFakeShareApi: BrowserCommand<[fake: FakeShareApi]> = async (context, fake) => {
  if (!("page" in context)) throw new Error("the fake share API needs the Playwright provider");
  const pattern = ROUTE_PATTERN(fake.token);
  const base = `/api/share/${fake.token}`;
  await context.page.unroute(pattern);
  await context.page.unroute(PAGE_PATTERN(fake.token));
  await context.page.route(PAGE_PATTERN(fake.token), (route) =>
    route.fulfill({ body: fake.sharePage, contentType: "text/html; charset=utf-8" }),
  );
  const { promise: released, resolve: release } = Promise.withResolvers<boolean>();
  holds.set(holdKey(context.sessionId, fake.token), { released, release });
  const inFlight = new Set<Promise<unknown>>();
  answering.set(holdKey(context.sessionId, fake.token), inFlight);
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
  await context.page.route(pattern, (route) => {
    const done = answer(route).finally(() => inFlight.delete(done));
    inFlight.add(done);
    return done;
  });
};

export const stopFakeShareApi: BrowserCommand<[token: string]> = async (context, token) => {
  if (!("page" in context)) throw new Error("the fake share API needs the Playwright provider");
  const key = holdKey(context.sessionId, token);
  holds.get(key)?.release(false);
  holds.delete(key);
  // Firefox aborts an unroute that meets a request still being answered.
  await Promise.allSettled([...(answering.get(key) ?? [])]);
  answering.delete(key);
  await context.page.unroute(ROUTE_PATTERN(token));
  await context.page.unroute(PAGE_PATTERN(token));
};

export const releaseFakeSharePicture: BrowserCommand<[token: string]> = (context, token) => {
  const hold = holds.get(holdKey(context.sessionId, token));
  if (hold === undefined) throw new Error(`the fake share API serves no token ${token}`);
  hold.release(true);
};
