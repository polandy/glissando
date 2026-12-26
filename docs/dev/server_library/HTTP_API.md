# The HTTP API

Served by the Node service behind Caddy at `/api/library/` (same origin as the app). JSON in and
out unless noted; an error answers `{ "error": "<code>", "detail": "…" }`. Ids are UUIDs made by
the server.

| Request                                                                  | Answer                                                                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/library`                                                       | 200 `{ "service": "glissando-library", "apiVersion": 1, "minClient": 1 }` — the discovery; `apiVersion` is the API the server speaks, `minClient` the oldest app it serves                                                                                                         |
| `GET /api/library/slideshows`                                            | 200 `{ "slideshows": [ { "id", "revision", "document" } ] }`, newest `createdAt` first                                                                                                                                                                                             |
| `GET /api/library/slideshows/{id}`                                       | 200 `{ "id", "revision", "document" }`, `ETag: "<revision>"`; 404 `notFound`                                                                                                                                                                                                       |
| `POST /api/library/slideshows` body: a document                          | 201 `{ "id", "revision" }`; 400 `invalidDocument`; 409 `musicMissing`; 413 `tooLarge`; 415 `notJson`                                                                                                                                                                               |
| `PUT /api/library/slideshows/{id}` `If-Match: "<rev>"`, document         | 200 `{ "revision" }`; 412 `revisionChanged` with `{ "current": { "id", "revision", "document" } }`; 404; 428 `revisionRequired` without `If-Match`; 400, 409, 413, 415 as for `POST`                                                                                               |
| `DELETE /api/library/slideshows/{id}`                                    | 204; 404                                                                                                                                                                                                                                                                           |
| `POST /api/library/music` body: the audio bytes, `Content-Type`          | 201 `{ "musicId" }`; 413 `tooLarge` over `MAX_MUSIC_BYTES` (200 MiB); 415 `notAudio` not one of the allowed audio types (mp3, mp4/m4a, aac, ogg, opus, wav, flac, webm)                                                                                                            |
| `GET` or `HEAD /api/library/music/{musicId}`                             | 200 the file with its stored `Content-Type`, `Accept-Ranges: bytes` and `ETag` (the content hash); one `Range: bytes=…` answers 206 with `Content-Range`, an unsatisfiable or malformed one 416 `badRange` with `Content-Range: bytes */size`; a matching `If-None-Match` 304; 404 |
| `GET /api/library/music/{musicId}/beats`                                 | 200 `{ "beats": <MusicBeats> }` or `{ "beats": null }` while no device has listened yet; 404                                                                                                                                                                                       |
| `PUT /api/library/music/{musicId}/beats` body: a `MusicBeats`            | 204; 400 `invalidBeats`; 404; 413 `tooLarge`; 415 `notJson`                                                                                                                                                                                                                        |
| `GET /api/library/music/{musicId}/loudness`                              | 200 `{ "loudness": <MusicLoudness JSON> }` or `{ "loudness": null }` while not measured yet; 404                                                                                                                                                                                   |
| `PUT /api/library/music/{musicId}/loudness` body: `MusicLoudness` JSON   | 204; 400 `invalidLoudness`; 404; 413 `tooLarge`; 415 `notJson`                                                                                                                                                                                                                     |
| `GET /api/library/slideshows/{id}/focus`                                 | 200 `{ "focus": { "<assetId>": <StoredFocus> } }`, one entry per picture that has one; 404                                                                                                                                                                                         |
| `PUT /api/library/slideshows/{id}/focus/{assetId}` body: a `StoredFocus` | 204; 400 `invalidFocus`; 404; 409 `newerFocus`; 413 `tooLarge`; 415 `notJson`                                                                                                                                                                                                      |

- **Picture files** (`…/slideshows/{id}/pictures/{sha256}`) and **link copies** (listed only by `?kind=linkCopy`; more refusals): `PICTURE_FILES.md`.
- **Share links** add `…/slideshows/{id}/share` (`POST`, `PUT`, `DELETE`) and the public `/api/share/` (`docs/dev/SHARE_LINK.md`).
- **TV remote** adds `/api/library/tv/`, the public `/api/tv/` and `/api/share/{token}/tv`, served by `server/tv/` beside the library (`docs/dev/TV_REMOTE.md`).
- **Too large**: a body over its path's limit answers 413 `tooLarge` with `Connection: close`.
  Up to `DRAIN_BUDGET_BYTES` (1 MiB) past the limit is read and dropped first so the answer
  reaches the client; a longer body is left unread and its connection closed after the 413
  (`server/collect-body.ts`).
- **Streamed bodies** (`server/serve.ts`): `POST /api/library/music` and a picture `PUT` are handed to their route as
  unread chunks with its limit, the route answers after reading them, and what it left unread is
  dropped within the same budget (past it the connection closes). A response body may be
  a `Readable` with its length; it is piped with backpressure, so a download does not block the
  event loop or the TV event streams' keep-alive.
- **Unreadable documents**: the list leaves out a slideshow whose stored document the service
  cannot read and logs it (`SERVER_DOCUMENT.md`).
- **Revision**: a positive whole number, 1 on create, +1 on every accepted `PUT`. Compared in the
  same transaction as the write. An `If-Match` other than the
  current `"<revision>"` (also `*` or a weak tag) is a stale one: 412.
- **Music storage** (ADR-0065): an upload is streamed to a hash-named file in `<data dir>/music/`
  and read from it; the row holds the hash and size and there is no `bytes` column (schema step 5). Deleting
  a row deletes its file only when no other row has the same hash. A row whose file is missing answers 404. A shared song (`/api/share/{token}/songs/{n}`, the TV's `show/songs/{n}`) answers `Range` the same way, its tags blank and with an `ETag` of its own (share_link/THE_LINK.md, Song tags).
- **Music**: a document naming, in any song, a `musicId` the server does not have is refused
  (409). Music no document references is deleted, its beats and loudness with it, on the first
  upload after `UNREFERENCED_MUSIC_GRACE_MS` (1 h, the service's injected clock) passed without an
  upload. Each upload restarts the grace of all unreferenced music, so a slow save that uploads
  its songs one by one before naming them keeps its earlier songs. The grace restarts too when a
  `PUT` or `DELETE` drops the last reference (`uploaded_at` is set to that time), so undoing a
  song's removal can name the music again.
- **Beats** (`MusicBeats`, `src/beats/music-beats.ts`, ADR-0021): a device `PUT`s what it found so
  later devices read it instead of detecting again; a later `PUT` replaces the stored result
  (two devices may race, but the same detector gives the same answer).
- **Loudness** (`MusicLoudness`, `src/loudness/measure-loudness.ts`, `docs/dev/library/MUSIC.md`):
  a device `PUT`s what the music analysis measured, as the compact dB/dBFS JSON
  `src/loudness/music-loudness-json.ts` defines, so later devices read it instead of measuring
  again; a later `PUT` replaces the stored result the same way beats does.
- **Focus** (`StoredFocus`, `src/library/picture-focus.ts`, ADR-0041): a device `PUT`s the focus it
  found for a picture so later devices read it instead of detecting again. No `If-Match`: the
  server keeps whichever result came from the newest detector, replacing a stored one only when
  the new `detector` is at least as high; an older one is refused with 409 `newerFocus` and the
  stored value is unchanged. A dropped picture's focus is deleted with the slideshow edit that
  drops it (no grace period, unlike music, because an Immich asset id is never reused).
- **Media type**: a `POST` or `PUT` of a slideshow carries `Content-Type: application/json`
  (parameters such as `charset` allowed), anything else answers 415 `notJson`. A cross-site page
  can make a browser send a form or `text/plain` request without asking, but not a JSON one, so
  this keeps another site from writing to the library.
- **Limits**: a document body up to 2 MiB (413 `tooLarge` above). Every other method or path under
  `/api/library/` answers 404 from the service; Caddy forwards only `/api/library` and
  `/api/library/*`.
