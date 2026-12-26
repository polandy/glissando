# The HTTP API

## Private (under `/api/library/`, behind the owner's sign-in)

| Request                                                                                     | Answer                                                                                                                                                                |
| ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/library/slideshows/{id}/share`, a JSON body, optionally `{ "expiresInSeconds" }` | 201 `{ "token", "createdAt", "expiresAt" }`; 200 with the same when already shared (the body is then ignored); 400 `invalidExpiry`; 404 `notFound`; 415 `notJson`     |
| `PUT /api/library/slideshows/{id}/share`, a JSON body `{ "expiresInSeconds" }`              | 200 `{ "token", "createdAt", "expiresAt" }`, the first and second as they were; 400 `invalidExpiry`; 404 `notFound` (no such slideshow) or `notShared`; 415 `notJson` |
| `DELETE /api/library/slideshows/{id}/share`                                                 | 204; 404 `notFound` (no such slideshow) or `notShared`                                                                                                                |

| `GET /api/library/link-copies` | 200, every link to a device slideshow ([LINK_LIST.md](LINK_LIST.md)), `Cache-Control: no-store` |

- `GET /api/library/slideshows` (each entry) and `GET /api/library/slideshows/{id}` also carry
  `"share": { "token", "createdAt", "expiresAt" }` or `"share": null`. `createdAt` and
  `expiresAt` are ISO 8601 date-times in UTC; `expiresAt` is `null` for a link that never
  expires, which is what a request without `expiresInSeconds` makes.
- **`expiresInSeconds`** is a whole number of seconds from 1 to ten years (315 360 000), or `null`; anything else is 400
  `invalidExpiry`. The server adds it to its own clock, so a phone's clock never matters. An
  expired link stays in the owner's `share` (the sheet shows "expired") until it is turned off or
  gets a new end.
- **`PUT` changes when the link ends**: `expiresInSeconds` from now, or never with `null` (or
  without it, as in `POST`). The token stays, so the address does too, and an expired link works
  again.
- **`DELETE` on a link copy** deletes the copy itself with its pictures, so its id answers 404
  afterwards; an ordinary slideshow only loses its link (STORAGE.md).
- `POST` and `PUT` need `Content-Type: application/json`, like every other write, so another site can't
  turn a link on or prolong it through the owner's browser (server_library/HTTP_API.md).

## Public (under `/api/share/<token>/`, no sign-in)

| Request                                          | Answer                                                                                                                                                                          |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/share/{token}`                         | 200 `{ "revision", "slideshow": <share document>, "beats": [ <MusicBeats> or null per song ], "loudness": [ <MusicLoudness> or null per song ] }`; 404 `notShared` or `expired` |
| `GET /api/share/{token}/{revision}/pictures/{n}` | 200 the picture (JPEG, through Caddy: Immich's preview, or a link copy's stored file); 404 `notShared`, `expired` or `noSuchPicture`                                            |
| `GET /api/share/{token}/songs/{n}`               | 200 the song's bytes with their `Content-Type`; 404 `notShared`, `expired` or `noSuchSong`                                                                                      |

- **The share document** is the server document's `slideshow` with the following changes, made
  by a pure function (`server/share-document.ts`). It keeps only the keys it names (an allow-list
  at each level), so a key added to the format stays on the server until it is named; a test
  fails for any key of the server document that is neither shared nor deliberately removed.
  - Each picture's `immichAssetId` or `storedPicture` (the file's hash) and any name are removed.
    Pictures are addressed by their position `n` (0-based), so a link copy's document has the same
    shape as any other.
  - The slideshow's `createdAt` and each picture's `capturedAt` are cut down to the first day of
    their month (UTC). The title fallback (COMPOSITION.md, Title) still works, and no exact date
    leaks.
  - Each song's `musicId` and file name are removed. Songs are addressed by their position in
    the playlist.
- **`{revision}` in a picture URL is only there for the cache**, so a reorder never serves a
  stale picture from the cache. The service always answers with picture `n` of the current
  revision. Pictures and songs answer with `Cache-Control: private, max-age=86400`, and the
  document answers with `no-store`.
- **Unknown token** and a turned-off link answer the same 404 `notShared`, so the API never
  says whether a token ever existed.
- **The day a link was last opened** is noted when `GET /api/share/{token}` answers 200, for every
  link: the UTC day only, written once per day, with no counter, address or user agent. Pictures,
  songs, a TV's pairing and a 404 note nothing. A day that cannot be written (a full disk) is logged,
  and the recipient still gets the slideshow.
- **An expired link** (the server's clock is at or past `expiresAt`) answers 404 `expired` on
  every public route, the picture check and `POST /api/share/{token}/tv` included. It says the
  link once worked, which only someone who holds the token learns.
- Every other method or path under `/api/share/` and `/s/` answers 404. Caddy routes only `GET`
  and `HEAD` of the exact shapes above, the token being 22 base64url characters, and answers 404
  to a request whose raw URI under `/s/` or `/api/share/` holds `%` or `..`: unescaped and
  cleaned, such a path could match another route than the share path the owner's sign-in let
  through.
- Without slideshows on the server (no data volume, `deploy/library-off.caddy`), `/api/share/` and
  `/s/` answer 404.

## How a picture is served

The service decides which picture a request gets, and Caddy sends the bytes. Caddy owns the Immich
key (ADR-0013), and the service never sees it. For
`/api/share/{token}/{revision}/pictures/{n}`, Caddy asks the service first (`forward_auth`
to `GET /internal/share-picture/{token}/{n}` on loopback; this path is never routed from
outside):

- The service answers 200 with one header, by the picture's source in the stored document:
  `X-Glissando-Immich-Asset: <uuid>`, or `X-Glissando-Stored-Picture: <slideshowId>/<sha256>` for a
  link copy (server_library/PICTURE_FILES.md, Link copies). Otherwise it answers 404 `notShared`,
  `expired` or `noSuchPicture` (also for an asset id that is no UUID, so nothing else lands in
  Immich's path, and for a stored picture whose file is gone or is not the size its row records).
- The file's name comes from the document and the slideshow's own id, never from the request: the
  request gives only the token and the number, and Caddy drops both headers when a client sends them.
  Caddy passes a non-2xx answer on to the client as it is. Caddy answers every other
  `/internal/` request 404.
- **An Immich picture**: Caddy fetches `GET /api/assets/<uuid>/thumbnail?size=preview` from Immich with the key.
  Before the response goes to the recipient, Caddy drops every response header except
  `Content-Type`, `Content-Length` and `ETag` (the last two only when Immich sends both), and
  sets the cache header above. A non-2xx answer from Immich reaches the recipient as its status
  only, with no body and no header.
- **A stored picture**: Caddy sends `<data dir>/pictures/<slideshowId>/<sha256>` itself, without
  Immich, as `Content-Type: image/jpeg` with the cache header above and an `ETag` of the file's date
  and size; `Last-Modified`, `Accept-Ranges` and `Vary` are dropped, so the answer carries the same
  headers as Immich's preview. Caddy can read the file because it runs in the service's container as
  the same user. Its file server answers a revalidation (304).
- **Picture size**: Immich's preview has its short edge at Immich's "Preview resolution"
  setting (1440 by default). At 2160, it covers what a 3840×2160 frame shows. The self-hosting
  guide recommends 2160 for a TV. The preview carries no GPS, camera or capture date, and its
  orientation is already applied (measured with Immich v3.3.1, see the mockup's Concept tab).

## Logs

The token is a secret. The service logs `/api/share/<token>/…` and `/s/<token>` with the token
replaced by `…` (the prefix in any case), and Caddy's log filter does the same: the share routes log to their own
logger (`log_name share`, its errors too), which also drops the query and the `Referer`. The owner's own proxy logs are theirs to
configure, and the self-hosting guide says so.
