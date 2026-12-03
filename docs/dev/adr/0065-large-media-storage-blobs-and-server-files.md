# ADR-0065: Large media is stored as Blobs on the device and as files on the server

**Status:** accepted; supersedes ADR-0003 where it stores device media as bytes, not Blobs

## Context

Media is stored as bytes plus MIME type in IndexedDB (ADR-0003) and as a `BLOB` column of the
server's `music` table (`server/sqlite-schema.ts`). Both hold a whole file in memory per read or
write: a 200 MiB music upload (`MAX_MUSIC_BYTES`) is buffered, written into the database file,
read back whole to answer a request, and cannot be answered with `Range`, so a seek in a long
song downloads everything. ADR-0059 requires every stored-data change to migrate, never wipe;
this one extends it by reference (its decision is unchanged).

## Options

**Device**

1. **Bytes in IndexedDB (today).** Works in every mode, but each read materialises the file.
2. **`Blob` values in IndexedDB.** Browsers keep them file-backed and hand out object URLs
   without copying. WebKit refuses `Blob`s in IndexedDB in ephemeral sessions (private
   browsing, the automated browsers the tests run in), which is why ADR-0003 rejected them.
3. **OPFS for media, IndexedDB for records.** Fastest and streamable, but a record in one
   storage with its media in another needs its own atomicity story (orphans, dangling
   references after a crash), and writable streams arrived late in Safari.

**Server**

1. **Bytes in SQLite (today).** One file to back up, but the database grows with the music,
   every read loads it whole and `Range` is not possible.
2. **Hash-named files next to the database, SQLite holding metadata only.** Streams in both
   directions, `Range` is a file seek, backup is the data directory.
3. **Server only, no client copy.** Rejected: offline playback is the product (`SCOPE.md`).

## Decision

- **Device: option 2 with a fallback.** Media is stored as a `Blob` in IndexedDB. A write probes
  once per session whether the engine accepts a `Blob`; where it refuses (WebKit private mode)
  the store keeps bytes plus MIME type, as today. A reader accepts both shapes, so a library
  can hold a mix. OPFS stays rejected for the reason in ADR-0003, which is still true.
- **Server: option 2.** Music is a file named by the hex SHA-256 of its content in
  `<GLISSANDO_DATA_DIR>/music/`, written by stream to a temporary name in that directory,
  hashed on the way, then renamed (an upload of known content is a no-op). `GET
/api/library/music/{musicId}` streams the file with `Accept-Ranges: bytes` and answers a
  valid `Range` with 206 and `Content-Range`, an unsatisfiable one with 416. SQLite holds
  `music(id, content_type, size, uploaded_at, …)` only. A file whose row is gone is removed by
  the same clean-up that deletes unreferenced music; a row whose file is missing answers 404
  and is dropped by that clean-up.

### Two-phase rollout

A server and a device update independently, and an older device meets a newer server, so the
reader ships before the writer.

1. **Tolerant readers first.** A release whose readers accept both shapes (device: bytes or
   `Blob`; server: file or `bytes` column) and writes nothing new. The schema version does not
   change.
2. **Writers and the version bump.** The next release writes the new shape and bumps the
   versions (ADR-0059 steps). SQLite step 4 (the music step) adds the `file_hash` and `size` columns and moves each music
   row's bytes to its file, **keeping the `bytes` column** (emptied only after the file is
   verified by size and hash), so a rollback to the previous release still finds a valid
   table. IndexedDB gets step v9: one cursor per media store (`pictures`, `videos`, `music`)
   rewrites each `{bytes, type}` as `{blob, type}`, one record per cursor step, inside the
   upgrade transaction, so a failing write aborts the upgrade and leaves v8 untouched. Where
   the once-per-open probe finds no Blob support the step leaves the records as bytes, as a
   new library there does.
3. **Later cleanup.** SQLite step 5 (shipped after the writers ran in production) verifies every
   row's file by size and hash, fails loud and rolls back on any mismatch, drops the `bytes`
   column and runs `VACUUM`; the bytes-shape reader may then go. Its open test starts from a
   version-4 database.

### Backup and rollback

- Before step 4 (and step 5) rewrites anything, the open copies `library.sqlite` to
  `library.sqlite.pre-v<stamp>` in the data directory (`VACUUM INTO`, so a WAL database is copied
  consistently), unless that file exists. A failed step leaves the database at its old stamp
  (ADR-0059) and the copy untouched; the service then refuses to start with the cause.
- **Server rollback**, up to phase 3: run the previous release; it ignores the new column and
  files and reads the kept `bytes`. Music saved only after the bump has no bytes: copy the
  pre-migration backup back, which loses those songs. After step 5 the only rollback is
  the `pre-v5` copy.
- **Device rollback**: an older release reads only the bytes shape. A `Blob` record it cannot
  read shows as missing media, so a device that must go back re-downloads from the server or
  re-imports; the data is never deleted by an update.

## Consequences

- Memory per upload or playback no longer grows with the file; seeking in long music costs one
  range.
- The data directory, not the database file alone, is now the backup unit. The online server
  backup must include `music/` once the writer ships.
- Two code paths per side exist until phase 3 and the later removal of the bytes reader; each
  has a test, and the fallback has a test that makes `Blob` writes fail.
- Exporting and video rendering still read media whole on the device; unchanged.
