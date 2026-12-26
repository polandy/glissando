import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import type { APIRequestContext, Page, Route } from "@playwright/test";
import { maxBodyBytes, type RequestBody } from "../../server/library-http";
import { createMemoryMusicFileStore } from "../../server/music-files";
import { createMemoryPictureFileStore } from "../../server/picture-files";
import { SLIDESHOW_KIND } from "../../src/server-library/slideshow-kind";
import { createTvHub, type TvHub } from "../../server/tv/tv-hub";
import type { LibraryRepository, SlideshowRecord } from "../../server/library-repository";
import { createTvHandler, isStreamAnswer } from "../../server/tv/tv-routes";
import type { FakeGlissandoServer } from "./fake-glissando-server";
import { TV_STREAM_PUSH_PATH, TV_STREAM_QUERY } from "./tv-stream-plugin";

/** The real hub and routes; fulfill() closes streams, so `tv-stream-plugin.ts` holds them open. */

/** Requests under these paths go to the TV handler, in the same context as `fakeGlissandoServer`. */
const TV_API_ROUTE = /\/api\/(tv\/.*|library\/tv\/.*|share\/[^/]+\/tv)$/;
/** Anchored: unanchored, `/tv$` also matches way B's `POST /api/share/<token>/tv` and wins. */
const TV_PAGE_ROUTE = /^https?:\/\/[^/]+\/tv$/;
const REMOTE_PAGE_ROUTE = /^https?:\/\/[^/]+\/r\/[^/]+$/;
/** Way A's picture route: Caddy answers it from Immich, through the TV's chosen slideshow. */
const TV_PICTURE_ROUTE = /\/api\/tv\/([^/]+)\/show\/\d+\/pictures\/(\d+)$/;
const SHARE_PAGE_FILE = "/share.html";
const REMOTE_PAGE_FILE = "/remote.html";
const HTTP_NOT_FOUND = 404;
/** How Playwright words the rejection of a request its finished test cut off. */
const TEST_ENDED = "Test ended";

/** A slideshow this fake's repository never reads or writes, named so a stub throws loudly. */
function unsupported(name: string): () => never {
  return () => {
    throw new Error(`the e2e TV fake's repository has no ${name}`);
  };
}

/** The fake library's slideshows, as the TV routes need to read them. */
function tvRepositoryOf(server: FakeGlissandoServer): LibraryRepository {
  const toRecord = (id: string, revision: number, document: SlideshowRecord["document"]) => ({
    id,
    revision,
    // The TV routes never read createdAt; a fixed value only satisfies the type.
    createdAt: 0,
    kind: SLIDESHOW_KIND.slideshow,
    document,
  });
  return {
    inTransaction: (work) => work(),
    listSlideshows: unsupported("listSlideshows"),
    findSlideshow: (id) => {
      const found = server.slideshows.find((slideshow) => slideshow.id === id);
      return found === undefined ? undefined : toRecord(found.id, found.revision, found.document);
    },
    insertSlideshow: unsupported("insertSlideshow"),
    updateSlideshow: unsupported("updateSlideshow"),
    deleteSlideshow: unsupported("deleteSlideshow"),
    share: unsupported("share"),
    changeShareExpiry: unsupported("changeShareExpiry"),
    unshare: unsupported("unshare"),
    shareOf: (id) => {
      const share = server.slideshows.find((slideshow) => slideshow.id === id)?.share;
      return share ? { token: share.token, createdAt: Date.parse(share.createdAt) } : undefined;
    },
    noteShareOpened: unsupported("noteShareOpened"),
    opensRecordedSince: unsupported("opensRecordedSince"),
    slideshowByShareToken: (token) => {
      const found = server.slideshows.find((slideshow) => slideshow.share?.token === token);
      return found === undefined ? undefined : toRecord(found.id, found.revision, found.document);
    },
    findMusic: () => undefined,
    countMusicWithHash: () => 0,
    insertMusic: unsupported("insertMusic"),
    deleteMusic: unsupported("deleteMusic"),
    findMusicBeats: () => undefined,
    putMusicBeats: unsupported("putMusicBeats"),
    findMusicLoudness: () => undefined,
    putMusicLoudness: unsupported("putMusicLoudness"),
    isMusicReferenced: unsupported("isMusicReferenced"),
    restartMusicGrace: unsupported("restartMusicGrace"),
    unreferencedMusicUploadedBefore: unsupported("unreferencedMusicUploadedBefore"),
    findPictureFocus: unsupported("findPictureFocus"),
    putPictureFocus: unsupported("putPictureFocus"),
    isPictureReferenced: unsupported("isPictureReferenced"),
    deletePictureFocus: unsupported("deletePictureFocus"),
    outdatedLinkCopies: unsupported("outdatedLinkCopies"),
    linkCopiesWithLink: unsupported("linkCopiesWithLink"),
    listPictures: unsupported("listPictures"),
    findPicture: unsupported("findPicture"),
    insertPicture: unsupported("insertPicture"),
    deletePicture: unsupported("deletePicture"),
    pictureBytesOf: unsupported("pictureBytesOf"),
  };
}

/** The built page's bytes: small files, read fresh rather than kept across the whole run. */
function builtPage(file: string): Uint8Array {
  return readFileSync(new URL(`../../dist${file}`, import.meta.url));
}

/** Serves `path` from `builtFile` as Caddy does: `no-cache`, `no-referrer`. */
function attachPageRoute(target: Page, pattern: RegExp, builtFile: string): void {
  void target.route(pattern, (route) =>
    route.fulfill({
      status: 200,
      headers: { "cache-control": "no-cache", "referrer-policy": "no-referrer" },
      contentType: "text/html",
      body: builtPage(builtFile),
    }),
  );
}

/** `route`'s body, in the shape `createTvHandler` reads it, `path`'s own limit enforced. */
function bodyOf(route: Route, path: string): RequestBody {
  const bytes = route.request().postDataBuffer() ?? new Uint8Array(0);
  return bytes.byteLength > maxBodyBytes(path) ? { kind: "tooLarge" } : { kind: "received", bytes };
}

/** `event.name`/`event.data` as one `text/event-stream` line, the shape `pipeEventStream` sends. */
function sseLine(event: { readonly name: string; readonly data: unknown }): string {
  return `event: ${event.name}\ndata: ${JSON.stringify(event.data)}\n\n`;
}

/** A line still on its way when the test ends has no reader left, so it is not a failure. */
function ignoreAfterTestEnd(error: unknown): undefined {
  if (error instanceof Error && error.message.includes(TEST_ENDED)) return undefined;
  throw error;
}

/** Pushes each line to `tv-stream-plugin.ts` in order, so the browser sees the hub's order. */
function streamPusher(request: APIRequestContext): Push {
  let pushed = Promise.resolve();
  const push = (path: string, line: string) => {
    pushed = pushed.then(async () => {
      const answer = await request
        .post(TV_STREAM_PUSH_PATH, { params: { path, line } })
        .catch(ignoreAfterTestEnd);
      if (answer !== undefined && !answer.ok()) {
        throw new Error(`pushing a TV stream line failed: ${String(answer.status())}`);
      }
    });
    return pushed;
  };
  return Object.assign(push, { settled: () => pushed });
}

interface Push {
  (path: string, line: string): Promise<void>;
  /** Resolves once every line pushed so far has reached the plugin. */
  settled(): Promise<void>;
}

/** Runs the real hub; a stream's events go to `tv-stream-plugin.ts`, `CloseStream` on close. */
async function answerTvApi(
  route: Route,
  handle: ReturnType<typeof createTvHandler>,
  push: Push,
  onOpen: (page: Page, close: () => void) => void,
): Promise<void> {
  const request = route.request();
  const url = new URL(request.url());
  const path = url.pathname;
  const answer = await handle({
    method: request.method(),
    path,
    headers: request.headers(),
    body: bodyOf(route, path),
  });
  if (!isStreamAnswer(answer)) {
    return route.fulfill({ status: answer.status, headers: answer.headers, body: answer.body });
  }
  let pushed = Promise.resolve();
  const closeStream = answer.open({
    send: (event) => {
      pushed = push(path, sseLine(event));
    },
    close: () => undefined,
  });
  onOpen(request.frame().page(), closeStream);
  await pushed;
  const target = new URL(url.toString());
  target.searchParams.set(TV_STREAM_QUERY, "1");
  await route.continue({ url: target.href });
}

/** Routes `target`'s TV API, pages and pictures onto the one hub the test's session lives on. */
function attachApiRoute(
  target: Page,
  handle: ReturnType<typeof createTvHandler>,
  push: Push,
  onOpen: (page: Page, close: () => void) => void,
  hub: TvHub,
  server: FakeGlissandoServer,
  photo: () => Uint8Array,
): void {
  void target.route(TV_API_ROUTE, (route) => answerTvApi(route, handle, push, onOpen));
  attachPageRoute(target, TV_PAGE_ROUTE, SHARE_PAGE_FILE);
  attachPageRoute(target, REMOTE_PAGE_ROUTE, REMOTE_PAGE_FILE);
  void target.route(TV_PICTURE_ROUTE, async (route) => {
    const [, tvKey, position] =
      TV_PICTURE_ROUTE.exec(new URL(route.request().url()).pathname) ?? [];
    const picture = pictureShownBy(hub, server, tvKey ?? "", Number(position));
    if (picture === undefined) {
      return route.fulfill({ status: HTTP_NOT_FOUND, json: { error: "notShown", detail: "" } });
    }
    if (server.goneFromImmich.has(picture.immichAssetId ?? "")) {
      return route.fulfill({ status: HTTP_NOT_FOUND });
    }
    return route.fulfill({ contentType: "image/jpeg", body: photo() });
  });
}

/** The picture at `position` of the slideshow the TV `tvKey` currently shows, if any. */
function pictureShownBy(hub: TvHub, server: FakeGlissandoServer, tvKey: string, position: number) {
  const source = hub.sourceOf(tvKey);
  if (source === undefined) return undefined;
  const slideshowId = source.kind === "chosen" ? source.slideshowId : undefined;
  const record = server.slideshows.find((slideshow) => slideshow.id === slideshowId);
  return record?.document.slideshow.pictures[position];
}

/** What `attachTvApi` hands back: a way to wire the same session into a further page. */
export interface TvApi {
  /** Call on every page (phone, TV, remote) before it navigates, so all share one hub. */
  attachTo(target: Page): void;
  /** Moves the hub's clock on, so a session idles out without the case waiting for it. */
  advanceTime(ms: number): void;
  /** Closes `target` as a TV that leaves; the other pages have the news before it returns. */
  closePage(target: Page): Promise<void>;
}

/** Wires the real `server/tv/` hub and routes on the fake library's slideshows into `page`. */
export function attachTvApi(
  page: Page,
  server: FakeGlissandoServer,
  photo: () => Uint8Array,
): TvApi {
  let advancedMs = 0;
  const now = () => Date.now() + advancedMs;
  const hub = createTvHub({ now, randomBytes });
  const handle = createTvHandler({
    repository: tvRepositoryOf(server),
    musicFiles: createMemoryMusicFileStore(),
    pictureFiles: createMemoryPictureFileStore(),
    hub,
    now,
    log: () => undefined,
  });
  const push = streamPusher(page.context().request);
  const openStreams = new Map<Page, (() => void)[]>();
  const onOpen = (target: Page, close: () => void) => {
    openStreams.set(target, [...(openStreams.get(target) ?? []), close]);
  };
  const attachTo = (target: Page) => {
    attachApiRoute(target, handle, push, onOpen, hub, server, photo);
  };
  attachTo(page);
  return {
    attachTo,
    advanceTime: (ms) => {
      advancedMs += ms;
    },
    closePage: async (target) => {
      for (const close of openStreams.get(target) ?? []) close();
      openStreams.delete(target);
      await push.settled();
      await target.close();
    },
  };
}
