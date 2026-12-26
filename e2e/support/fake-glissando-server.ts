import type { Page, Route } from "@playwright/test";
import { readFileSync } from "node:fs";
import type { StoredFocus } from "../../src/library/picture-focus";
import type { ServerDocument } from "../../src/server-library/server-document";
import {
  FAKE_SHARE_CREATED_AT,
  answerCopyPicture,
  answerLinkList,
  answerShare,
  answerShareApi,
} from "./fake-glissando-share";
import { attachTvApi } from "./fake-tv-api";

/** A recorded answer of a real Immich (`src/immich/fixtures`). */
export function immichFixture<Answer>(name: string): Answer {
  const bytes = readFileSync(new URL(`../../src/immich/fixtures/${name}.json`, import.meta.url));
  return JSON.parse(new TextDecoder().decode(bytes)) as Answer;
}

/** An asset as Immich's search lists it; only the fields the cases read are typed. */
export interface ImmichAsset {
  readonly id: string;
  readonly originalFileName: string;
}

interface ImmichSearch {
  readonly assets: { readonly items: ImmichAsset[]; readonly nextPage: string | null };
}

const RECORDED_PAGE = immichFixture<ImmichSearch>("search-all-page-1");

/** "All photos" of the fake Immich: the recorded first page of a real library, as its only one. */
export const LIBRARY_PAGE: ImmichSearch = {
  assets: { items: RECORDED_PAGE.assets.items, nextPage: null },
};

/** A server slideshow as the fake library service keeps it. */
export interface LibraryRecord {
  readonly id: string;
  revision: number;
  document: ServerDocument;
  /** Its link (share_link/HTTP_API.md, Private); null while it is not shared. */
  share: {
    readonly token: string;
    readonly createdAt: string;
    readonly expiresAt: string | null;
  } | null;
  /** The UTC day its link was last opened, as the list of links tells it. */
  lastOpenedAt?: string;
  /** Each picture's focus the library service holds (ADR-0041), by Immich asset id. */
  readonly focus: Map<string, StoredFocus>;
  /** Set for a link copy (`?kind=linkCopy`): its picture files by SHA-256; null where unread. */
  readonly linkCopyPictures?: Map<string, Uint8Array | null>;
}

/** What the fake self-hosted Glissando saw and holds; the case changes `goneFromImmich`. */
export interface FakeGlissandoServer {
  /** The library service's slideshows, oldest first. */
  readonly slideshows: LibraryRecord[];
  /** Immich assets whose originals the app asked for. */
  readonly originalsAsked: string[];
  /** Immich assets whose preview (the 1440-pixel rendition) the app asked for. */
  readonly previewsAsked: string[];
  /** Assets Immich answers 404 for, as for a photo deleted in Immich. */
  readonly goneFromImmich: Set<string>;
  /** Links made so far; each one's token ends in its count, so sharing again makes a new link. */
  linksMade: number;
  /** The instant the links expire by; `advanceShareTime` moves it. */
  shareNowMs: number;
  /** What `GET /api/library` answers; a case changes it to play another server version. */
  discovery: Record<string, unknown>;
  /** Call on each page the case opens, before it navigates: context routes miss early requests. */
  attachPage(page: Page): void;
  /** Moves the TV hub's clock on, so a TV session idles out without the case waiting for it. */
  advanceTvTime(ms: number): void;
  /** Moves the clock the share links expire by on, so a link ends without the case waiting. */
  advanceShareTime(ms: number): void;
  /** Closes a TV page so the TV hub sees the TV go, as the real server does when it leaves. */
  closeTvPage(page: Page): Promise<void>;
}

const IMMICH_ROUTE = /\/immich\/(.*)$/;
const LIBRARY_ROUTE = /\/api\/library(\/.*)?$/;
const ASSET_IMAGE = /^api\/assets\/([^/]+)\/(thumbnail|original)$/;
const SLIDESHOW_PATH =
  /^\/slideshows\/([^/]+)(\/share|\/focus(?:\/([^/]+))?|\/pictures\/([0-9a-f]{64}))?$/;
/** The recipient's page and the public share API (share_link/HTTP_API.md, Public). */
const SHARE_PAGE_ROUTE = /\/s\/[^/]+$/;
const SHARE_API_ROUTE = /\/api\/share\/.*$/;
/** Every link the fake makes, as a real token looks: 22 characters of base64url. */
const HTTP_OK = 200;
const HTTP_NO_CONTENT = 204;
const HTTP_CREATED = 201;
const HTTP_NOT_FOUND = 404;
const HTTP_PRECONDITION_FAILED = 412;
const HTTP_CONFLICT = 409;

/** Fake `/immich/`, `/api/library` and share routes in memory; nothing waits on timing. */
export async function fakeGlissandoServer(
  page: Page,
  photo: () => Uint8Array,
): Promise<FakeGlissandoServer> {
  const server: FakeGlissandoServer = {
    slideshows: [],
    originalsAsked: [],
    previewsAsked: [],
    goneFromImmich: new Set(),
    linksMade: 0,
    shareNowMs: Date.parse(FAKE_SHARE_CREATED_AT),
    advanceShareTime: (ms) => {
      server.shareNowMs += ms;
    },
    discovery: { service: "glissando-library", apiVersion: 1, minClient: 1 },
    attachPage: () => {
      throw new Error("fakeGlissandoServer has not finished setting itself up yet");
    },
    advanceTvTime: () => {
      throw new Error("fakeGlissandoServer has not finished setting itself up yet");
    },
    closeTvPage: () => {
      throw new Error("fakeGlissandoServer has not finished setting itself up yet");
    },
  };
  const attachLibraryRoutes = async (target: Page) => {
    await target.route(IMMICH_ROUTE, (route) => answerImmich(route, server, photo));
    await target.route(LIBRARY_ROUTE, (route) => answerLibrary(route, server, photo));
  };
  await attachLibraryRoutes(page);
  const tvApi = attachTvApi(page, server, photo);
  const attachShareRoutes = (target: Page) => {
    void target.route(SHARE_PAGE_ROUTE, (route) =>
      route.fulfill({
        status: HTTP_OK,
        headers: { "cache-control": "no-cache", "referrer-policy": "no-referrer" },
        contentType: "text/html",
        body: readFileSync(new URL("../../dist/share.html", import.meta.url)),
      }),
    );
    void target.route(SHARE_API_ROUTE, (route) => answerShareApi(route, server, photo));
  };
  attachShareRoutes(page);
  server.closeTvPage = tvApi.closePage;
  server.attachPage = (target: Page) => {
    void attachLibraryRoutes(target);
    attachShareRoutes(target);
    tvApi.attachTo(target);
  };
  server.advanceTvTime = tvApi.advanceTime;
  return server;
}

function answerImmich(route: Route, server: FakeGlissandoServer, photo: () => Uint8Array) {
  const request = route.request();
  const path = new URL(request.url()).pathname.match(IMMICH_ROUTE)?.[1] ?? "";
  if (path === "api/server/version")
    return route.fulfill({ json: immichFixture("server-version") });
  if (path === "api/albums") return route.fulfill({ json: immichFixture("albums") });
  // The optional-permission probes of the status check.
  if (path === "api/timeline/buckets" || path === "api/view/folder/unique-paths") {
    return route.fulfill({ json: [] });
  }
  if (path === "api/people") return route.fulfill({ json: { people: [], hasNextPage: false } });
  if (path === "api/search/metadata") return route.fulfill({ json: LIBRARY_PAGE });
  if (path === "api/faces") return route.fulfill({ json: [] });
  const image = path.match(ASSET_IMAGE);
  if (image === null) return route.fulfill({ status: HTTP_NOT_FOUND });
  const [, assetId = "", kind] = image;
  if (kind === "original") server.originalsAsked.push(assetId);
  if (kind === "thumbnail" && new URL(request.url()).searchParams.get("size") === "preview") {
    server.previewsAsked.push(assetId);
  }
  if (server.goneFromImmich.has(assetId)) return route.fulfill({ status: HTTP_NOT_FOUND });
  return route.fulfill({ contentType: "image/jpeg", body: photo() });
}

function answerLibrary(route: Route, server: FakeGlissandoServer, photo: () => Uint8Array) {
  const request = route.request();
  const method = request.method();
  const path = new URL(request.url()).pathname.match(LIBRARY_ROUTE)?.[1] ?? "";
  // The TV remote's private routes (docs/dev/tv_remote/HTTP_API.md); fakeTvApi answers them.
  if (path.startsWith("/tv/")) return route.fallback();
  if (path === "" && method === "GET") {
    return route.fulfill({ json: server.discovery });
  }
  if (path === "/slideshows" && method === "GET") {
    const listed = server.slideshows.filter((record) => record.linkCopyPictures === undefined);
    return route.fulfill({ json: { slideshows: listed.reverse() } });
  }
  if (path === "/slideshows" && method === "POST") {
    const linkCopy = new URL(request.url()).searchParams.get("kind") === "linkCopy";
    const record = {
      id: `server-slideshow-${String(server.slideshows.length + 1)}`,
      revision: 1,
      document: request.postDataJSON() as ServerDocument,
      share: null,
      focus: new Map<string, StoredFocus>(),
      ...(linkCopy && { linkCopyPictures: new Map<string, Uint8Array | null>() }),
    };
    server.slideshows.push(record);
    return route.fulfill({
      status: HTTP_CREATED,
      json: { id: record.id, revision: record.revision },
    });
  }
  if (path === "/link-copies" && method === "GET") return answerLinkList(route, server);
  const [, id, suffix, focusAssetId, sha256] = path.match(SLIDESHOW_PATH) ?? [];
  const record = server.slideshows.find((slideshow) => slideshow.id === id);
  if (record === undefined) {
    return route.fulfill({ status: HTTP_NOT_FOUND, json: { error: "notFound", detail: path } });
  }
  if (suffix === "/share") return answerShare(route, server, record, path);
  if (sha256 !== undefined) return answerCopyPicture(route, record, sha256, path, photo);
  if (suffix === "/focus") return answerFocusList(route, record);
  if (focusAssetId !== undefined) return answerFocusPut(route, record, focusAssetId, path);
  if (method === "GET") return route.fulfill({ json: record });
  if (method === "PUT") {
    if (request.headers()["if-match"] !== `"${String(record.revision)}"`) {
      return route.fulfill({
        status: HTTP_PRECONDITION_FAILED,
        json: { error: "revisionChanged", detail: path, current: record },
      });
    }
    record.revision += 1;
    record.document = request.postDataJSON() as ServerDocument;
    return route.fulfill({ json: { revision: record.revision } });
  }
  return route.fulfill({ status: HTTP_NOT_FOUND, json: { error: "notFound", detail: path } });
}

/** Every picture's focus the fake holds for the slideshow (ADR-0041, GET .../focus). */
function answerFocusList(route: Route, record: LibraryRecord) {
  const focus: Record<string, StoredFocus> = {};
  for (const [assetId, value] of record.focus) focus[assetId] = value;
  return route.fulfill({ json: { focus } });
}

/** Keeps a picture's focus, refusing one from a detector older than what is already kept. */
function answerFocusPut(route: Route, record: LibraryRecord, encodedAssetId: string, path: string) {
  if (route.request().method() !== "PUT") {
    return route.fulfill({ status: HTTP_NOT_FOUND, json: { error: "notFound", detail: path } });
  }
  const assetId = decodeURIComponent(encodedAssetId);
  const stored = route.request().postDataJSON() as StoredFocus;
  const current = record.focus.get(assetId);
  if (current !== undefined && current.detector >= stored.detector) {
    return route.fulfill({ status: HTTP_CONFLICT, json: { error: "newerFocus", detail: path } });
  }
  record.focus.set(assetId, stored);
  return route.fulfill({ status: HTTP_NO_CONTENT });
}
