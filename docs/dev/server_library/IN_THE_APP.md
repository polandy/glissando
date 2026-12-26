# In the app

## Availability

`ServerLibraryAvailability` (`src/server-library/`) asks `./api/library` whenever Immich's
availability answers (not while it is `checking` or `offline`). The server library is **on** when
that answers the discovery and Immich is available; **offline** when the device is offline
(Immich's `offline`: the Glissando server is out of reach) and the last answer this session was
the discovery; otherwise **off**; **checking** until Immich and the first discovery have answered.
A discovery that cannot reach the server, or that the server answers 5xx or with a new sign-in
(the forward auth's redirect), keeps the last answer, also the remembered one; of two under way,
the later one counts. The discovery also carries `apiVersion` and `minClient`
(`library-api-version.ts`; a server from before them is version 1):
an app older than `minClient`, or a server older than the app's oldest supported one, makes the
state **incompatible** with a toast: "Please update Glissando" or "Your Glissando server is older…". Off, nothing below shows; the app is as without this feature.

## What this device remembers

`ServerLibraryMemory` (`src/server-library/server-library-memory.ts`) keeps in `localStorage`,
fail-soft (a device whose storage refuses remembers nothing):

- whether the server library was on at the last answer (`glissando.serverLibrary`), so a cold
  start without the network shows the server section **offline** rather than hiding it;
- the last server list's cards (id, title, picture count, duration, music), which that offline
  section shows greyed out.

## Library (start screen)

- With the server library on or offline, the library has two sections: "On this device" (the
  device's slideshows, the "Library" eyebrow and "Open file" above it) and "On your Glissando
  server", each its own grid; the dashed "New slideshow" card ends the server grid. Server cards
  carry a chip "Server" at the cover's top left. Covers are Immich thumbnails.
- Under the server heading one muted line: "Pictures stay in Immich. Shared by everyone who opens
  this Glissando." Offline: "Offline. Server slideshows play again once this device reaches your
  Glissando server. To take one along, open it and choose “Keep a copy on this device”." — the
  cards greyed out, not opening, with the line "Needs your Glissando server".
- No server slideshow yet: the section shows only its heading, the line and the dashed card.
- No slideshow on the device: under "On this device" the muted line "Nothing on this device
  yet." instead of its grid.

## Where a new slideshow lives

By its source, Immich on the server: [NEW_SLIDESHOW_HOME.md](NEW_SLIDESHOW_HOME.md).

## A server slideshow's screen

- The info panel gains a row under "Play": the server glyph, "On your Glissando server", below it
  "Pictures linked from Immich · edits saved for everyone", right a status: "Saved" (mint dot),
  "Saving …" while an edit is in flight. A device slideshow's row reads "On this device" with
  "All 24 from Immich · plays offline" or "20 from Immich, 4 from this device · plays offline"
  (only when the server library is on).
- **Edits** go through the same editors; each is a `PUT` naming the revision of the version it
  was made on: the one the screen opened or a refusal showed, moved on only by this app's own
  saves. A reread or list (after playing, "Show on TV", a focus scan) never moves it, so an edit
  of a version another device has replaced is refused, not stored over it. 412: the
  edit is not applied, the edits queued behind it (made on the same version) are dropped, the screen shows the returned current version and the toast "Changed in
  another window or on another device. Showing the latest version." 404: back to start with "This slideshow no longer
  exists." A network failure: the edit and those queued behind it are not applied, the coral toast "Couldn't save. Your
  Glissando server isn't answering." and the screen keeps the last saved version.
- **Adding pictures**: Immich only, linked, as a new server slideshow's (the lead leaves out
  downscaling); "Add" stores them with one edit at the revision last seen. Refused as an edit
  is, with its toasts: 412 adds nothing and the add screen takes the current version (its
  pictures become the known ones), keeping the selection for another "Add"; a network failure
  adds nothing and keeps the selection.
- **Files from this device** while adding: offered as a device copy with those files added
  ([DEVICE_FILES.md](DEVICE_FILES.md)).
- **Missing pictures**: a picture Immich answers 404 for (thumbnail or original) shows as a dashed
  tile "No longer in Immich"; below the strip the lemon notice "n pictures are no longer in Immich.
  They are skipped when playing." with "Remove them". The player skips it.
- **⋯ menu**: "Keep a copy on this device" (subtitle "Downloads n pictures. Plays offline."),
  "Export" (subtitle "A .glissando file, pictures downloaded from Immich"), separator, "Delete
  slideshow …" (subtitle "For every device"; the confirmation says so).
- **Keep a copy**: a sheet "Keep a copy on this device?" — "Downloads n pictures from Immich and
  the music. The copy plays offline and appears under “On this device”." / "Later edits to either
  one stay in that one." — Cancel / "Download and keep". It runs like an import (originals
  through `decodePicture`, each picture's own focus ([FOCUS.md](FOCUS.md)), claims, all or
  nothing, title made unique, a title or closing slide over a picture kept over that picture's
  copy; a picture no longer in Immich fails the copy with the coral toast "A picture is no longer
  in Immich. Remove it, then the copy works.", Immich not answering with "Couldn't copy the
  slideshow." and "Retry" — `keepCopyOnDevice`), the header progress
  "Copying “title” … 34 %"; done: toast "Copied to this device" with "Open". Copies of different
  slideshows run side by side, each with its own progress (`ServerCopyFlows`) in the header after
  a running export's, the line under the bar following the first of them; choosing it again
  while that slideshow's copy runs joins the running copy. A copy runs to its end: there is no
  cancel.
- A device slideshow's ⋯ menu adds (server library on) "Save on the server" ("A copy for every
  device at home"). All pictures from Immich: the sheet "Save on the server?" — "Every device that
  opens this Glissando can then play and edit it. Its n pictures stay in Immich and are linked,
  not uploaded. The music (3.1 MB) is stored on the server." / "The slideshow on this device stays
  as it is. The two copies are independent." — Cancel / "Save on the server". Some from the
  device (a video slide counts as one, whatever its poster's origin, as the server keeps no clip): "n pictures are only on this device", listing their file names, "Upload them to Immich
  and add them from there, or save the slideshow without them." — Cancel / "Save without these
  n"; with no picture from Immich at all, the same sheet with Cancel only. Once the copy exists,
  its pictures' focus is put there too ([FOCUS.md](FOCUS.md)). Done: toast "Saved on
  the server" with "Open". Not answering: the coral toast "Couldn't save on the server. Your
  Glissando server isn't answering." Refused, as the request the server refused names it: a 413
  for the music "Couldn't save on the server: the music is larger than 200 MB.", a 413 for the
  slideshow "… the slideshow is larger than 2 MB.", any other refusal "Your Glissando server
  refused the slideshow." — each a coral toast, the refusal logged.

## Playing and exporting

- `ServerSlideshowStore` (`src/server-library/`) implements the slices of `LibraryStore` the
  slideshow screen, editors, player and exports use: `pictureBlob(assetId)` fetches the original
  through `/immich/` and makes the display rendition on the device, in a worker (Immich's preview
  where the original cannot be decoded, as on import), for the editors, exports and the copy;
  `playbackPictureBlob` is Immich's preview, what the player shows in 1440 (ADR-0027; on the
  device it is the stored display rendition); both take an `AbortSignal` that cancels the
  download; `thumbnailBlob` is Immich's thumbnail; `musicBlob` the server's music; `pictureFocus`
  the server's own focus, laid over by this session's `putPictureFocus` ([FOCUS.md](FOCUS.md));
  `musicBeats`/`musicLoudness`
  (with `put…`) keep beats and loudness beside the server music, measured by the first device
  opening the slideshow in the player or music editor (`serverAnalysisPass`). Both stores share the type
  `SlideshowStore` (`src/library/library-store.ts`).
- Errors the screens tell apart: an unknown slideshow is `SlideshowNotFoundError` as on the
  device; an edit at a stale revision `SlideshowChangedError` carrying the current slideshow; a
  server out of reach or failing (network, 5xx) `ServerLibraryUnavailableError`; a picture Immich
  answers 404 for `PictureMissingFromImmichError`; Immich itself unavailable
  `ImmichUnavailableError` (also reported to `ImmichAvailability`). Every slideshow the store
  hands out carries its `revision`; `updateSlideshow` names the slideshow's own `revision`,
  followed through the store's own later saves (`OwnRevisions`: an edit with a function, e.g. a
  song taken over by the open screen, moves it too), never through a read or list; one without a `revision` fails loud and sends nothing. Edits are
  applied one at a time (`EditSaver` sends the next once the one before settled); a refusal
  drops the edits queued behind it. `updateSlideshowWith` edits the version last seen. A list or
  read answered with an older revision than the one last seen (sent before an edit, answered
  after it) keeps the newer one.
- Before playing, the player measures and prepares the pictures in this device's quality
  ([app/PREPARING.md](../app/PREPARING.md), ADR-0027): 1440 from `playbackPictureBlob`, 4K from
  `pictureBlob` (`serverRenditionFor` in `server-playing.ts`). It opens them from the prepared
  renditions and decodes three slides beyond the screen instead of one (`picturesAheadFor`). It
  plays without the pictures the screen already knows are missing or preparing found missing; one that fails with a 404 while playing is added
  to them and the player restarts without it, where its slide would have begun (`PlayerLayer`,
  `server-playing.ts`). Any other failure stops playing with "Immich isn't answering"; its Close
  goes back to the slideshow.
- Video and web page export work the same way (the pictures are fetched as they are needed).
  The video sheet's estimate does not depend on the pictures and shows as for a device
  slideshow; the web page sheet measures no picture, as that would download them all, and its
  size line says "pictures downloaded from Immich" instead of a number.
