# Storage

The table is `share_links(slideshow_id PRIMARY KEY REFERENCES slideshows ON DELETE CASCADE,
token UNIQUE, created_at, expires_at, last_opened_at, owner)`; `owner` is nullable and unread (ADR-0063);
`expires_at` is nullable (schema version 3), empty for a link that never expires;
`last_opened_at` is nullable (schema version 8), the start of the UTC day the link was last opened, empty
until an opening is noted. The one-row table `share_link_opens(recorded_since)` holds the time step 8
ran: an older link without a day may have been opened before it. The
`LibraryRepository` contract gains `share(id, { token, createdAt, expiresAt? })`,
`changeShareExpiry(id, expiresAt)`, `unshare(id)`, `shareOf(id)`, `slideshowByShareToken(token)`,
`noteShareOpened(id, day)` (writes only a day that is not the one noted), `opensRecordedSince()` and
`linkCopiesWithLink()` (one statement: the link copies that have a link, with the sum of their picture
bytes); the service makes the token. Changing a link's end keeps its last opened day; turning it off
drops the day with the row.
The SQLite adapter turns foreign keys on for the cascade. The SQLite adapter and the in-memory fake run
the same contract suite.

A link copy (`slideshows.kind`, server_library/PICTURE_FILES.md) is shared by the same table and
routes. Its pictures are the files `pictures/<slideshowId>/<sha256>` in the data volume; the link
stores no path to them, the stored document names each picture's hash.

A link copy lives only as long as its link: turning the link off deletes the copy, its picture rows
and its files. The service's daily clean-up deletes a copy still without a link one day after it was
created, and one whose link expired more than 30 days ago (server_library/SERVICE.md, Clean-up).
