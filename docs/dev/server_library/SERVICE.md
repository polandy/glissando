# The service

`server/` — TypeScript, bundled into one file at image build (`npm run build:server`, into
`dist-server/`), run by the image's Node. Node's types are declared for the parts used
(`server/node-modules.d.ts`), as `e2e/` does.

- **Config** (`server/config.ts`), parsed once at start: `GLISSANDO_DATA_DIR` (a writable
  directory; the database is `library.sqlite` in it) and the internal `GLISSANDO_LIBRARY_PORT`
  (loopback port, set by the entrypoint). Unknown `GLISSANDO_*`/`IMMICH_*` settings stop the
  start (the entrypoint already does this; `GLISSANDO_DATA_DIR` joins its known settings). The
  entrypoint hands the service these two settings only, never the Immich key.
- **Storage** (`node:sqlite`): tables `slideshows(id, revision, created_at, document, owner, kind)`,
  `music(id, content_type, uploaded_at, owner, file_hash, size)`, `music_beats(music_id, beats)`,
  `picture_focus(asset_id, detector, focus, found_at)` (ADR-0041),
  `pictures(slideshow_id, sha256, bytes, created_at)` (step 6, ADR-0070) and
  `share_links(slideshow_id, token, created_at, expires_at, owner, last_opened_at)` with
  `share_link_opens(recorded_since)` (step 8, share_link/STORAGE.md), times in
  milliseconds since the epoch; `owner` is a nullable text column, unread and unwritten (ADR-0063), and every non-read request carrying a `Remote-User` header is logged as `<method> <redacted path> by "<user>"`; WAL mode; every write in one transaction. The schema version is
  `PRAGMA user_version` (`SQLITE_SCHEMA_VERSION`, the number of steps in `SQLITE_STEPS`); each step after the database's version runs with its stamp in one transaction, and a newer one stops the start, untouched (ADR-0059). Whether music or a
  picture is referenced is read from the documents (`json_extract`), so no second record of it can
  drift.
  The `music` table's `bytes` column is replaced by hash-named files in `music/` next to the
  database, streamed and served with `Range`, in two schema steps, each with a pre-migration copy
  of the database (ADR-0065). Step 4 adds `file_hash` and `size`, copies the database to
  `library.sqlite.pre-v4` (`VACUUM INTO`, unless that file exists), writes every row's bytes to
  `music/<sha256>` (idempotent, a file of the wrong size is replaced) and records hash and size,
  all in one transaction, so a crash leaves the old stamp and a rerun finishes. Step 5 copies the
  database to `library.sqlite.pre-v5` (unless that file exists), then, in one transaction, checks
  that every row's file exists with the stored size and SHA-256 and drops `bytes`; a row that
  fails stops the start with the song and the cause, and the step rolls back, leaving the
  database at version 4 with `bytes`. After the commit `VACUUM` returns the freed pages. The only
  rollback past step 5 is to stop the service, restore `library.sqlite.pre-v5` over
  `library.sqlite` (and delete the `-wal` and `-shm` files next to it) and run the previous release;
  songs uploaded after the step exist only as files and are lost to that copy's rows.
- **Picture files** (ADR-0070, `PICTURE_FILES.md`): `pictures/<slideshowId>/<sha256>` next to the
  database, one JPEG at most 8 MiB (`MAX_PICTURE_BYTES`), one slideshow's at most 2 GiB together
  (`SLIDESHOW_PICTURES_QUOTA_BYTES`). Step 6 only adds the empty `pictures` table;
  step 7 adds `slideshows.kind`, `slideshow` on every existing row (`PICTURE_FILES.md`, Link copies);
  step 8 adds the empty `share_links.last_opened_at` and notes when it ran.
- **Clean-up** (`server/link-copy-cleanup.ts`, started by `main.ts`): once the service listens and then
  every 24 hours, on the injected clock and `Repeat` timer, it deletes
  - every link copy without a link that was created more than one day ago (a younger one may still
    be uploading);
  - every link copy whose link expired more than 30 days ago (until then a new end revives it);
  - every file `pictures/<slideshowId>/<name>` last written more than one day ago that no row names
    (`server/orphaned-pictures.ts`), if its name is a SHA-256 or `upload-<uuid>.tmp`. Anything else
    in that folder is not the service's and stays, and so does an emptied slideshow folder.

  It never deletes an ordinary slideshow. Each run logs
  `clean-up deleted: link copies <n>, orphaned picture files <n>`. A copy that cannot be deleted or a
  slideshow folder that cannot be cleaned up is logged to stderr and tried again the next day; the
  others still go. Only a run that cannot read the database or `pictures/` itself logs
  `clean-up failed` instead.

- **Backup** (`server/backup.ts`): `glissando-library.mjs backup <file>`, run beside the service,
  writes the database into the new file (`VACUUM INTO`), then copies `pictures/` and `music/` into the
  new folder `<file>.files/` (real copies, no hard links). It fails when the file or the folder
  exists, before it writes anything. The database goes first, so a file its rows name is there to be copied unless it
  was deleted meanwhile; uploads under way are left out. A copy that fails midway exits 1 and leaves
  what it wrote.
- **Ports**: a `LibraryRepository` (the SQLite adapter and an in-memory fake run the same contract
  suite), a clock, an id source and a random source (for share tokens), all injected into the request handler, which is a pure
  function of request → response tested in-process without sockets.
- **Request bodies** are read up to the path's limit (`maxBodyBytes`); a larger one is read to
  its end and dropped, then answers 413 and closes the connection, so the client receives the 413
  rather than a reset connection.
- **Log**: one line per request (`glissando-library: <method> <path> <status>`) to stdout; never
  a body, and never a share token (share_link/HTTP_API.md, Logs). An unexpected failure answers 500 `internalError` and logs its stack to stderr.
