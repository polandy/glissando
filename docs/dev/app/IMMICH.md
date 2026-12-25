# Immich

Only the self-hosted Glissando offers Immich (ADR-0013, `docs/user/self-hosting.md`); the key lives in
its container, the app has no key field. `immich/immich-availability.ts` asks
`./immich/api/server/version` when the app opens, when the pictures step opens and on "Check
again", and publishes an `ImmichStatus` (`src/immich/immich-client.ts`): available, not set up
(the Immich box stays hidden), offline, Immich unreachable from the server, key rejected,
permission missing, sign-in expired (the owner's proxy redirected). If the version answer does
not match Immich's API, the error is reported and the status stays "checking". A problem a request
meets while browsing or importing is published at once (`report(kind)`); the next check may clear
it.

`immich/ImmichRoute.svelte`, under the crumbs "Library / New slideshow / Immich" (adding
pictures: "title / Add media / Immich"; an album adds its name), opened from "In Immich"
([NAVIGATION.md](NAVIGATION.md), "A new slideshow") or "Add media"
(route `{ screen: "immich", albumId, slideshowId }`, `slideshowId` null for a new slideshow); ← goes back a level (album → albums → library or "Add media"),
keeping the selection; a new visit from the library starts with none. `immich/immich-browser.ts` holds the selection, the tab, the albums and the
feeds read so far for as long as what it feeds lives (`immich-browsers.ts` keeps one per
adding's intake, and one per visit for a new slideshow):

- **JPEG only**: one predicate in `immich/photo-page-reader.ts` lists a picture when its
  `originalMimeType` is `image/jpeg` (or `image/jpg`, `image/pjpeg`), else, without a MIME type,
  when its file name ends in `.jpg`, `.jpeg`, `.jpe` or `.jfif`; HEIC, PNG, WebP, RAW and the rest
  are left out and counted per day. A RAW+JPEG pair is two assets in Immich, so it shows once, as
  its JPEG (the metadata search returns stacked assets too). Videos are not affected. A page that
  yields no JPEG is followed by the next one at once, so the list never stalls; "That's all"
  counts JPEGs, and Immich's album and month counts include every format.
- **Tabs** "All pictures" (first), "Albums", "People" and "Folders". People, Folders and the month
  jump each need one more permission of the server's key (`person.read`, `folder.read`,
  `timeline.read`); a tool the status lacks, or whose list answers 403, is hidden (not reported
  as unavailable) and the settings name it. All pictures has a month jump (a sheet on a phone, a
  rail on a desktop; each month with "≈ count") and a Favourites chip; People opens a person to
  their pictures like an album; Folders walks the path with a crumb and subfolder rows. A day and
  a source view note the not-JPEG assets left out ("12 not JPEG, hidden").
- **All photos**: the library's photos newest first, grouped by day (heading "Sat, 12 July 2025",
  mono count, "Select day" / "Deselect day"), square tiles from Immich's thumbnails loaded lazily.
  The next 60 load when the list nears its end (shimmering tiles meanwhile); after the last page
  "That's all · n photos". Videos are listed with a play glyph and their length in the corner of
  the tile when the slideshow lives on the device; a server slideshow links photos only and does
  not list them. A picked video is downloaded whole — Immich's playable version (its transcoded
  copy, else the original), never streamed; one whose `Content-Length` is over `MAX_VIDEO_BYTES` or the device limit
  is refused as _videoTooLarge_ before its bytes are read — and becomes a video slide (docs/dev/player/VIDEO_SLIDES.md);
  its tile shows the wait, and a failed download names the video at its tile like a photo's.
- **Albums**: a grid of covers with name and "n photos · date range" (mono), a filter field
  (by name; "No album matches"), shimmering cards while loading. The circle on a cover selects the
  whole album (all its photos, fetched page by page), a badge counts what is selected in it. An
  album opens to its photos by day, with "Select all n" / "Select none"; "n videos hidden" when it
  has any that are not listed (a server slideshow); an empty album says so. Immich counts an
  album's videos with its photos, so the count of photos, "Select all n" and "n videos hidden" are exact once all of its pages are read (the
  first page of a small album; until then "n photos" is Immich's count and the button "Select
  all"), and the badge counts only photos already read from that album.
- **Already in**: a photo already in the slideshow being added to, or already taken in by the
  import, shows dimmed with a check chip "Already in", cannot be selected and is passed over by
  "Select day", "Select all" and a whole album; the album view says "n already in".
- **Selection** spans both tabs and several albums. A tile toggles with a tap (check circle, the
  photo inset on a peach tint). A shift-click gives every photo shown from the last tapped one to
  this one the last tapped one's state (selected or not), across days; the next shift-click
  re-aims from the same photo. The footer reads "n selected (from k albums, when k ≥ 2)" or "Tap photos or
  pick a whole album", with "Clear selection" and "Add n". Adding to a slideshow returns to "Add media" with
  them (a server slideshow's are linked, not downloaded); for a new slideshow "Add n" makes it
  ([NEW_SLIDESHOW_HOME.md](../server_library/NEW_SLIDESHOW_HOME.md)).
- A failing request names its problem with "Try again" ("Reload" for an expired sign-in, which
  only a reload brings back); the selection stays. Immich unreachable
  (or an unexpected error) reads "Immich isn't answering"; a problem the user can act on reads
  "Immich can't be used right now" with its one line from the settings (e.g. "Immich rejects the
  server's key."). A failed whole-album select fails that album only: its card, or the album
  view under "Select all", shows the line, and the next toggle tries again. A toggle while the
  album's photos are being fetched is ignored, and a photo deselected meanwhile stays deselected.
  The album route shows "Loading the album …" while the albums load, and their failure with "Try
  again"; an album no longer in Immich reads "This album is no longer in Immich" with "Back to
  albums".
  E2E-146 fails the photo search with a 502, reads the message with the selection kept, and tries
  again.

**Settings** shows a read-only "Immich" group: "Through this Glissando server · Immich 3.3.1 ·
n albums" (the server's version) when available; "Not set up" with "How to set it up" (the self-hosting guide) when not;
otherwise the problem in one line ("The Glissando backend cannot reach the Immich server.", "Immich
rejects the server's key.", "The server's key lacks permissions." naming the five, "Your sign-in
has expired.") with "Check again" (or "Reload" for the sign-in). The cause in detail is in the
container's log, never in the app. The status check also probes the three optional tools
(`GET api/timeline/buckets`, `api/people`, `api/view/folder/unique-paths`); a 403 there marks
only that permission missing, and the available line gets "Hidden, the server's key lacks:
People (person.read)". An install whose key predates these tools adds them to the key by hand
(`docs/user/self-hosting.md`, step 1).
