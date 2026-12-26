# The copy of a device slideshow

A link to a slideshow on this device points to a link copy on the Glissando server
(server_library/PICTURE_FILES.md, ADR-0070). `publishLinkCopy` (`src/server-library/link-copy.ts`)
makes it when the link sheet's "Make the link" or "Update the link" is chosen (IN_THE_APP.md,
`DeviceCopySession`); the sheet estimates its size with `estimateLinkCopy` as it opens. It gets
its server client, scaler, hash, device store, memory and clock injected (`src/wire-server.ts`).
`crypto.subtle` is missing over plain `http:`, so hash with `src/sample-music/sha256.ts`.

1. **Open**: create the copy without pictures, or go on with the remembered one. One the server no
   longer has (404) is replaced by a new copy.
2. **Pictures**, one by one: scaled to the web page's Standard size (`sharp`, at most 1920 × 1080,
   JPEG q 0.85; one that fits goes as stored, or, a PNG or WebP from
   a `.glissando` file, as a JPEG of its own size), hashed, asked for with `HEAD`, sent if absent.
3. **Songs**, as saving on the server sends them. The server has no lookup for a song, so every run
   sends them all again; the same bytes stay one file there.
4. **Document**: replaced only now, so until then a link shows the copy as it was.

- **Progress** after each picture and song: `{ done, count, bytesDone }`. `done` and `count` are
  pictures; `bytesDone` also counts songs and pictures the server already had.
- **Estimate** (`estimateLinkCopy`): Σ picture bytes × kept share of the pixels + song bytes.
- **Left out**: video clips, returned as `leftOut` with the reason; a title slide on a clip moves to
  the first remaining picture, a closing slide to the last. The document has no trip chapters, `focus`
  or `place`, like every server document, and keeps each picture's device size. Beats and loudness
  are not sent, so a link shows the pictures at even times and plays songs unlevelled.
- **Abort** stops before the next upload and rejects with the signal's reason. What was sent stays.
- **Failures** are a `LinkCopyError` whose `reason` (`LINK_COPY_FAILURE`) and message name nothing
  private; `cause` holds the original error, for the log only. A 507 is `quotaExceeded` by its code,
  else `serverStorageFull`. The service has no answer of its own for a full disk: it answers 500,
  which reads as `serverUnavailable`.
- **Memory** (`link-copies.ts`): `localStorage` key `glissando.linkCopies`, a JSON map from slideshow
  id to `{ copyId, madeAt, finished }`. Written with `finished: false` once the copy exists, then
  `true` with the new date once the document is replaced; renewing a finished copy leaves it `true`
  meanwhile. A broken value or entry reads as none. The entry is removed once its link is turned
  off, and when reading the copy's link answers 404 (`copyShareLinkApi`); the link calls go to
  `copyId` only while `finished`, so an unfinished copy reads as not shared. The list of links
  ([LINK_LIST.md](LINK_LIST.md)) does not need this memory: it marks a remembered copy as "from this device"
  and removes its entry when the link is turned off there (`slideshowOfCopy`).
- **Removal** (`link-copy-removal.ts`): once a device slideshow is finally deleted (its undo gone),
  `removeLinkCopy` sends `DELETE` for its copy, which takes the link along, in the background (the
  slideshow screen leaves without waiting for it); a 404 counts as deleted,
  and the entry is then removed. A server that does not answer keeps the entry (the failure is
  logged), and `removeLeftLinkCopies` deletes every copy whose slideshow this device no longer
  stores as the app starts (`serverSlideshowSessions`).
