import type { Route } from "@playwright/test";
import { EXPIRED_LINK_GRACE_MS } from "../../server/link-copy-cleanup";
import { shareDocumentOf } from "../../server/share-document";
import type { FakeGlissandoServer, LibraryRecord } from "./fake-glissando-server";
import { silentTrack } from "./media";

const SHARE_API_PATH = /^\/api\/share\/([^/]+)(?:\/(\d+)\/pictures\/(\d+)|\/songs\/(\d+))?$/;
const FAKE_SHARE_TOKEN_PREFIX = "fakeShareToken";
const FAKE_SHARE_TOKEN_COUNT_DIGITS = 8;
const MS_PER_SECOND = 1000;
/** What the list counts for each picture, whatever its file holds. */
const FAKE_PICTURE_BYTES = 1_800_000;
const HTTP_OK = 200;
const HTTP_NO_CONTENT = 204;
const HTTP_CREATED = 201;
const HTTP_NOT_FOUND = 404;
/** When the fake made every link: a fixed instant, so nothing reads the clock. */
export const FAKE_SHARE_CREATED_AT = "2026-10-11T09:30:00.000Z";

/** The private share route (share_link/HTTP_API.md, Private). */
export function answerShare(
  route: Route,
  server: FakeGlissandoServer,
  record: LibraryRecord,
  path: string,
) {
  const method = route.request().method();
  if (method === "POST") {
    const created = record.share === null;
    if (created) {
      server.linksMade += 1;
      const count = String(server.linksMade).padStart(FAKE_SHARE_TOKEN_COUNT_DIGITS, "0");
      record.share = {
        token: FAKE_SHARE_TOKEN_PREFIX + count,
        createdAt: FAKE_SHARE_CREATED_AT,
        expiresAt: requestedEnd(route, server),
      };
    }
    return route.fulfill({ status: created ? HTTP_CREATED : HTTP_OK, json: record.share });
  }
  const changes = method === "PUT";
  if (changes || method === "DELETE") {
    if (record.share === null) {
      return route.fulfill({ status: HTTP_NOT_FOUND, json: { error: "notShared", detail: path } });
    }
    if (changes) {
      record.share = { ...record.share, expiresAt: requestedEnd(route, server) };
      return route.fulfill({ json: record.share });
    }
    record.share = null;
    // A link copy lives only as long as its link (share_link/HTTP_API.md).
    if (record.linkCopyPictures !== undefined) {
      server.slideshows.splice(server.slideshows.indexOf(record), 1);
    }
    return route.fulfill({ status: HTTP_NO_CONTENT });
  }
  return route.fulfill({ status: HTTP_NOT_FOUND, json: { error: "notFound", detail: path } });
}

/** A link copy's picture file (server_library/PICTURE_FILES.md): `HEAD` asks, `PUT` stores, `GET` reads. */
export function answerCopyPicture(
  route: Route,
  record: LibraryRecord,
  sha256: string,
  path: string,
  photo: () => Uint8Array,
) {
  const pictures = record.linkCopyPictures;
  const method = route.request().method();
  if (pictures !== undefined && method === "HEAD") {
    return route.fulfill({ status: pictures.has(sha256) ? HTTP_OK : HTTP_NOT_FOUND });
  }
  if (pictures !== undefined && method === "PUT") {
    // Null in WebKit, whose inspector hands no Blob body to Playwright; see `answerShareApi`.
    pictures.set(sha256, route.request().postDataBuffer());
    return route.fulfill({ status: HTTP_CREATED });
  }
  const file = pictures?.get(sha256);
  if (file !== undefined && method === "GET") {
    return route.fulfill({ contentType: "image/jpeg", body: file ?? photo() });
  }
  return route.fulfill({ status: HTTP_NOT_FOUND, json: { error: "notFound", detail: path } });
}

/** Every link to a device slideshow, newest first (share_link/LINK_LIST.md). */
export function answerLinkList(route: Route, server: FakeGlissandoServer) {
  const linkCopies = server.slideshows.flatMap(
    ({ id, document, share, lastOpenedAt, ...record }) =>
      record.linkCopyPictures === undefined || share === null
        ? []
        : [
            {
              id,
              title: document.slideshow.title,
              pictureCount: document.slideshow.pictures.length,
              pictureBytes: document.slideshow.pictures.length * FAKE_PICTURE_BYTES,
              firstPicture: document.slideshow.pictures[0]?.storedPicture?.sha256 ?? null,
              share: {
                ...share,
                lastOpenedAt: lastOpenedAt ?? null,
                removedAt: share.expiresAt === null ? null : removedAt(share.expiresAt),
              },
            },
          ],
  );
  return route.fulfill({
    json: { opensRecordedSince: FAKE_SHARE_CREATED_AT, linkCopies: linkCopies.reverse() },
  });
}

const removedAt = (expiresAt: string): string =>
  new Date(Date.parse(expiresAt) + EXPIRED_LINK_GRACE_MS).toISOString();

/** When a link ends that the request asks for: ISO 8601, or null for never. */
function requestedEnd(route: Route, server: FakeGlissandoServer): string | null {
  const body = (route.request().postDataJSON() ?? {}) as { expiresInSeconds?: number | null };
  const seconds = body.expiresInSeconds ?? null;
  return seconds === null
    ? null
    : new Date(server.shareNowMs + seconds * MS_PER_SECOND).toISOString();
}

/** The public share API: the document, the pictures and the songs, each song silent. */
export function answerShareApi(route: Route, server: FakeGlissandoServer, photo: () => Uint8Array) {
  const path = new URL(route.request().url()).pathname;
  const notFound = (error: string) =>
    route.fulfill({ status: HTTP_NOT_FOUND, json: { error, detail: path } });
  const match = path.match(SHARE_API_PATH);
  if (match === null) return notFound("notFound");
  const [, token, revision, position, songPosition] = match;
  const record = server.slideshows.find((slideshow) => slideshow.share?.token === token);
  if (route.request().method() !== "GET" || record === undefined) return notFound("notShared");
  const expiresAt = record.share?.expiresAt ?? null;
  if (expiresAt !== null && server.shareNowMs >= Date.parse(expiresAt)) return notFound("expired");
  const { slideshow } = record.document;
  if (songPosition !== undefined) {
    const song = slideshow.songs[Number(songPosition)];
    if (song === undefined) return notFound("noSuchSong");
    return route.fulfill({
      contentType: song.mimeType,
      body: silentTrack("song.wav", song.durationMs / MS_PER_SECOND).buffer,
    });
  }
  if (revision === undefined) {
    return route.fulfill({
      json: {
        revision: record.revision,
        slideshow: shareDocumentOf(slideshow),
        beats: slideshow.songs.map(() => null),
        loudness: slideshow.songs.map(() => null),
      },
    });
  }
  const picture = slideshow.pictures[Number(position)];
  if (picture === undefined) return notFound("noSuchPicture");
  const stored = picture.storedPicture?.sha256;
  if (stored !== undefined) {
    const file = record.linkCopyPictures?.get(stored);
    if (file === undefined) return notFound("noSuchPicture");
    return route.fulfill({ contentType: "image/jpeg", body: file ?? photo() });
  }
  if (server.goneFromImmich.has(picture.immichAssetId ?? "")) {
    return route.fulfill({ status: HTTP_NOT_FOUND });
  }
  return route.fulfill({ contentType: "image/jpeg", body: photo() });
}
