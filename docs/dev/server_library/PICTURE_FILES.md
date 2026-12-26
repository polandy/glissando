# Picture files on the server

The server keeps copies of a slideshow's pictures for a link to a device slideshow (ADR-0070). No
public route serves them yet, and nothing in the app uploads them yet. The routes sit under
`/api/library/`, behind the same proxy rules as the music routes (ADR-0063).

| Request                                                               | Answer                                                                                                                 |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `PUT /api/library/slideshows/{id}/pictures/{sha256}` body: JPEG bytes | 201 stored; 200 already there; 400 `notAJpeg`; 404 `notFound`; 413 `tooLarge`; 422 `hashMismatch`; 507 `quotaExceeded` |
| `HEAD /api/library/slideshows/{id}/pictures/{sha256}`                 | 200 with `Content-Length`, so a client skips what is there; 404                                                        |
| `GET /api/library/slideshows/{id}/pictures/{sha256}`                  | 200 the bytes, `Content-Type: image/jpeg`, `Cache-Control: private, max-age=31536000, immutable`; 404                  |

- **Accepted** only when the body starts like a JPEG (`FF D8 FF`), is at most `MAX_PICTURE_BYTES`
  (8 MiB), its SHA-256 equals `{sha256}` and the slideshow exists. A `{sha256}` that is not 64
  lower-case hex digits matches no route (404), so no path leaves the slideshow's folder.
- **Quota**: 507 when the slideshow's pictures together would pass
  `SLIDESHOW_PICTURES_QUOTA_BYTES` (2 GiB). A picture already there answers 200 and takes no more.
- **Streamed** like the music upload (`HTTP_API.md`, Streamed bodies): the body goes to a temporary
  `upload-<uuid>.tmp` in the slideshow's own folder while it is hashed and checked, then the row is
  written and the file renamed to its hash. A refused body leaves no file; a temporary file a crash
  left behind is removed when the service starts. A rename that fails removes the new row again.
- **A row without its file** (a crash between row and rename, or a restored database copy) answers
  404 to `HEAD` and `GET`; the next `PUT` of those bytes stores the file again and answers 201.
- **Folder**: `<data dir>/pictures/<slideshowId>/<sha256>`; the row is `pictures (slideshow_id,
sha256, bytes, created_at)`, primary key `(slideshow_id, sha256)` (`SERVICE.md`, Storage).
- **Deleting a slideshow** deletes its rows (`ON DELETE CASCADE`) and then its folder; a folder
  that cannot be deleted is logged, the deletion still answers 204.
- **Code**: `server/picture-files.ts` (the injected `PictureFileStore`, on disk and in memory),
  `server/picture-routes.ts`, `server/sqlite-pictures.ts`.
