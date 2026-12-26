# ADR-0070: The Glissando server keeps picture copies for a link to a device slideshow

**Status:** accepted. Supersedes in part ADR-0018 (its sentence "The server stores slideshows,
never pictures").

## Context

A share link (`docs/dev/SHARE_LINK.md`) exists only for a server slideshow, whose pictures are
Immich assets the server can hand out. A slideshow on a device cannot get a link: its pictures
are files on that device, and the user was told to rebuild the slideshow from Immich first. That
is a lot of work for "send this to grandma", and impossible for pictures that are not in Immich.

## Options weighed

- **Tell the user to move the slideshow to the server** — what the app says today; it works only
  for pictures that are in Immich, and a rebuilt slideshow loses its device-only pictures.
- **Send a video instead** — the export exists, but a video is large to send, plays at one
  resolution and is no living link the user can turn off.
- **A hosted relay outside the user's server** — rejected: the pictures would leave the user's own
  machines, which breaks the privacy promise of the README ("Your pictures never leave your
  device").
- **A copy on the user's own Glissando server** — chosen.

## Decision

- **The server may keep copies of a device slideshow's pictures**, made when the user asks for a
  link and removed when the link is turned off. They stay on the user's own Glissando server.
  The server part comes first: it keeps the copies and removes them with their slideshow or their
  link; the app's part, making them for a link, follows.
- **One folder per slideshow**: `<data dir>/pictures/<slideshowId>/<sha256>`, each file named by
  the SHA-256 of its JPEG bytes, recorded in the table `pictures (slideshow_id, sha256, bytes,
created_at)` (schema version 6). Deleting the slideshow deletes its rows and its folder.
- **Limits**: one picture is at most 8 MiB, one slideshow's pictures at most 2 GiB together.
- **"Copies, not sync" (ADR-0018) stays**: a copy is not kept in sync with the device by itself;
  a later edit on the device reaches the copy only when it is uploaded again.
- The routes and their answers: `docs/dev/server_library/PICTURE_FILES.md`.

## The document and the kind

- **A copy is a server slideshow of its own kind**: the `slideshows` row has a `kind`, `slideshow` or
  `linkCopy` (schema version 7), so a copy shares the routes, revisions and deletion of every server
  slideshow. A table of its own would have doubled all of these. The library's list leaves copies
  out, since the user's slideshow is the one on the device.
- **The kind is not in the document**: it is fixed at creation (`?kind=linkCopy`), so no save can
  turn a copy into a library slideshow or back.
- **A picture names its file by hash**: from server document version 9 on a picture has either an
  `immichAssetId` or a `storedPicture: { sha256 }`. A link copy holds only stored pictures, an
  ordinary slideshow none, so one slideshow never needs two ways to hand out its pictures.
- **A document never names a picture that was not uploaded**: such a save is refused with the list
  of missing hashes, so a copy is created empty and filled once its pictures are uploaded.
- **Caddy sends a shared copy's files, the service names them**: the public address and its check are
  those of an Immich picture (ADR-0025), so there is one token check and one public shape. Streaming
  through the service would work too, but would need a second public picture route in the proxy; the
  cost of Caddy reading the data volume is that both must keep running as the same user in one
  container (`docs/dev/share_link/HTTP_API.md`, How a picture is served).

## Finding and ending a link

- **Whoever is signed in can list every link to a device slideshow** (`GET /api/library/link-copies`)
  and turn any of them off. The browser that made a link remembers its copy only until its storage is
  cleared, and then nobody could end the link. The proxy's sign-in is the proof (ADR-0063), so every
  member of the household sees the title and first picture of every such link. No public path lists
  anything.
- **The server records the day a link was last opened**, so a person can tell a link in use from a
  forgotten one: the UTC day of the last opening, written at most once per day (schema version 8). It
  keeps no counter, address or user agent, which would say more about the recipient than the question
  needs. The time the schema step ran is stored too, since "never opened" would be a guess for an
  older link.

## Consequences

- The server's disk use grows with every linked device slideshow, bounded per slideshow by the
  quota; the setup guide says so.
- The backup covers the `pictures/` folder, not only the database.
- The privacy sentences in the app and the README stay true only as "on this device or your own
  Glissando server"; the task that lets the app make such a link changes them.
- The server deletes data on a schedule: a copy without a link after a day, one whose link expired
  after 30 more days, and picture files no row names (`docs/dev/server_library/SERVICE.md`, Clean-up).
