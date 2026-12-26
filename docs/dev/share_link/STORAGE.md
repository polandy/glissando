# Storage

The table is `share_links(slideshow_id PRIMARY KEY REFERENCES slideshows ON DELETE CASCADE,
token UNIQUE, created_at, expires_at, owner)`; `owner` is nullable and unread (ADR-0063);
`expires_at` is nullable (schema version 3), empty for a link that never expires. The
`LibraryRepository` contract gains `share(id, { token, createdAt, expiresAt? })`,
`changeShareExpiry(id, expiresAt)`, `unshare(id)`, `shareOf(id)` and `slideshowByShareToken(token)`; the service makes the token.
The SQLite adapter turns foreign keys on for the cascade. The SQLite adapter and the in-memory fake run
the same contract suite.

A link copy (`slideshows.kind`, server_library/PICTURE_FILES.md) is shared by the same table and
routes. Its pictures are the files `pictures/<slideshowId>/<sha256>` in the data volume; the link
stores no path to them, the stored document names each picture's hash.

A link copy lives only as long as its link: turning the link off deletes the copy, its picture rows
and its files. The service's daily clean-up deletes a copy still without a link one day after it was
created, and one whose link expired more than 30 days ago (server_library/SERVICE.md, Clean-up).
