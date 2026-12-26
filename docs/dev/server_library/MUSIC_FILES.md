# Music files on the server

The server keeps music bytes as files in `<data dir>/music/`, each named by the hex SHA-256 of
its content (ADR-0065). `server/music-files.ts` defines the injected `MusicFileStore`
(write, ranged read as a stream, delete, exists, size), a Node fs implementation and an
in-memory one for tests; `server/node-modules.d.ts` types the Node modules it uses.

- **Write** streams the chunks into a temp file in the same directory while hashing, then
  renames it to the hash name: atomic, and the same content twice is one file.
- **Crash safety**: a crash before the rename leaves only a temp file, which the next open
  of the store removes; a named file is always complete. The temp file is fsynced before the
  rename and the folder after it, so a write that answered has survived a power loss too. The fsync
  is its own injected step (not `createWriteStream`'s `flush`), so a test sees its order. The
  migration's `writeMusicFileSync` does the same.
- **Not yet used**: `main.ts` opens the store on the configured data directory, no route
  reads or writes it yet.
