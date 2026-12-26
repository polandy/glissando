# Picture files on the server

The server keeps copies of a slideshow's pictures for a link to a device slideshow (ADR-0070). Once a
link copy is shared, its link and a TV showing it play these files
(`../share_link/HTTP_API.md`, How a picture is served); `../share_link/DEVICE_COPY.md` says how the
app makes a copy. The routes below sit under `/api/library/`, behind the same proxy rules as the music routes (ADR-0063).

| Request                                                               | Answer                                                                                                                 |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `PUT /api/library/slideshows/{id}/pictures/{sha256}` body: JPEG bytes | 201 stored; 200 already there; 400 `notAJpeg`; 404 `notFound`; 413 `tooLarge`; 422 `hashMismatch`; 507 `quotaExceeded` |
| `HEAD /api/library/slideshows/{id}/pictures/{sha256}`                 | 200 with `Content-Length`, so a client skips what is there; 404                                                        |
| `GET /api/library/slideshows/{id}/pictures/{sha256}`                  | 200 the bytes, `Content-Type: image/jpeg`, `Cache-Control: private, max-age=31536000, immutable`; 404                  |

## Link copies

A stored slideshow has a `kind` (`src/server-library/slideshow-kind.ts`): `slideshow`, or
`linkCopy` for the copy of a device slideshow made for a link. It is set on creation and never
changes. A link copy uses the slideshow routes of `HTTP_API.md`, with these differences:

| Request                                        | Answer                                                                                                                                   |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/library/slideshows?kind=linkCopy`   | creates a link copy; without `kind`, an ordinary slideshow; 400 `invalidKind` for any other value (`slideshow` too) or a repeated `kind` |
| `POST`, `PUT` with a picture of the wrong kind | 400 `mixedPictures`, naming the first: a link copy holds only `storedPicture` entries, an ordinary slideshow none                        |
| `POST`, `PUT` naming a picture not stored      | 409 `missingPictures` with `{ "missing": [ "<sha256>" ] }`, each hash once                                                               |
| `GET /api/library/slideshows?kind=linkCopy`    | 200 `{ "linkCopies": [ { "id", "title", "createdAt", "expiresAt" } ] }`, the copies that have a link; 400 `invalidKind` as for `POST`    |
| `GET /api/library/slideshows`                  | lists no link copy; `GET`, `PUT` and `DELETE` by id reach it, 404 once it is deleted                                                     |

- **The list of shared copies** lets anyone behind the sign-in end a link whose device is lost or has
  forgotten the copy: `DELETE …/{id}/share` with a listed `id` turns the link off and deletes the copy.
  It lists the newest copy first; `createdAt` and `expiresAt` are the link's (`null`: no end), and a
  copy whose link has expired is listed too. It names no token. The app does not show this list yet.
- **Order for a client**: create the link copy with an empty `pictures` list, upload the pictures,
  then replace the document. The files belong to the slideshow, so a new copy has none stored.
- **Stored** means that the slideshow has the picture's row; the document's save does not look at
  the file. A row whose file was lost is found with `HEAD` (above).
- **Replacing** the document deletes no picture file; one no longer named stays until the slideshow
  is deleted.
- **It goes with its link**: turning the link off deletes the copy, and a daily clean-up deletes
  copies without a link or with one long expired (`SERVICE.md`, Clean-up). The app sends `DELETE`
  for the copy once its device slideshow is deleted (`HttpLinkCopyClient.remove`, a 404 counting as
  deleted; share_link/DEVICE_COPY.md, Removal), and its upload checks for a Cancel once more after
  the document is replaced, leaving the copy unfinished.

## The files

- **Accepted** only when the body starts like a JPEG (`FF D8 FF`), is at most `MAX_PICTURE_BYTES`
  (8 MiB), its SHA-256 equals `{sha256}` and the slideshow exists. A `{sha256}` that is not 64
  lower-case hex digits matches no route (404), so no path leaves the slideshow's folder.
- **Quota**: 507 when the slideshow's pictures together would pass
  `SLIDESHOW_PICTURES_QUOTA_BYTES` (2 GiB). A picture already there answers 200 and takes no more.
- **Streamed** like the music upload (`HTTP_API.md`, Streamed bodies): the body goes to a temporary
  `upload-<uuid>.tmp` in the slideshow's own folder while it is hashed and checked, then the row is
  written and the file renamed to its hash. A refused body leaves no file; a temporary file a crash
  left behind is removed when the service starts, or by the daily clean-up (`SERVICE.md`). A rename that fails removes the new row again.
  The temporary file is fsynced before the row is written, the slideshow's folder after the rename
  (and the pictures folder after a slideshow's folder is made), so a 201 has survived a power loss.
- **A row without its whole file** (a crash between row and rename, a restored database copy, or a
  file shorter or longer than the row's `bytes`) answers 404 to `HEAD` and `GET`; the next `PUT` of
  those bytes stores the file again and answers 201.
- **Folder**: `<data dir>/pictures/<slideshowId>/<sha256>`; the row is `pictures (slideshow_id,
sha256, bytes, created_at)`, primary key `(slideshow_id, sha256)` (`SERVICE.md`, Storage).
- **Deleting a slideshow** deletes its rows (`ON DELETE CASCADE`) and then its folder; a folder
  that cannot be deleted is logged, the deletion still answers 204, and the daily clean-up deletes
  its files later (`SERVICE.md`).
- **Code**: `server/picture-files.ts` (the injected `PictureFileStore`, on disk and in memory),
  `server/picture-routes.ts`, `server/sqlite-pictures.ts`.
