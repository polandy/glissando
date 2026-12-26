# Storage layout

One IndexedDB database, `glissando` (schema version 9). An upgrade keeps the data: a new library
gets the current stores, one at version 8 or newer runs the migration steps after its version,
and an older one is refused untouched with `UnmigratableLibraryError` (ADR-0059). A schema change
adds a step, never a wipe; step 8 → 9 rewrites bytes records as Blobs (ADR-0065). Each open probes
once whether a throwaway database stores a Blob; where not (WebKit private mode) writes stay bytes. A slideshow record holds `songs` (ADR-0023); one holding a single
`music` is not read:

| Object store | Key      | Value                                                                                                                                                                                                                                                                        |
| ------------ | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `slideshows` | `id`     | the slideshow record (`StoredSlideshow`)                                                                                                                                                                                                                                     |
| `pictures`   | media id | display and thumbnail rendition, `{blob, type}` (bytes + type where the engine refuses Blobs)                                                                                                                                                                                |
| `music`      | media id | the music file, `{blob, type}` (or bytes + type, as above)                                                                                                                                                                                                                   |
| `imports`    | `id`     | a claim (import in progress or undoable removal): `startedAt`, media ids; a running import of a created slideshow also `slideshowId`, `expectedCount`, `arrivedCount` ([ABANDONED_IMPORTS.md](ABANDONED_IMPORTS.md)); all three optional, so older records need no migration |
| `focus`      | media id | a picture's `StoredFocus`: its `PictureFocus` (subject box, scenery, or none, ADR-0012; its sharpness on screen where measured, ADR-0061) and the `detector` version that found it (ADR-0041)                                                                                |
| `beats`      | media id | a track's `MusicBeats`: its beat times and tempo, or none (ADR-0021)                                                                                                                                                                                                         |
| `videos`     | media id | a video's original file as chosen, `{blob, type}` (or bytes + type, as above; ADR-0034)                                                                                                                                                                                      |
| `loudness`   | media id | a track's `MusicLoudness`: its measured integrated loudness (docs/dev/library/MUSIC.md)                                                                                                                                                                                      |

Media is written while importing, the slideshow record last. Edits on the slideshow screen
replace the record through `updateSlideshow`, which reads it in the same transaction and throws
`SlideshowNotFoundError` when it is gone (`updateSlideshowWith(id, edit)` does the same with a pure
edit of the record as stored), so an edit (or an Undo) from a tab still showing a
slideshow deleted elsewhere never brings it back; that tab goes back to start with the toast
"This slideshow no longer exists." Every write of the record through `updateSlideshow` or
`updateSlideshowWith` raises its optional `revision` (absent counts as 0, so older records need no
migration). `updateSlideshow` stores only an edit whose `revision`, followed through the writes this
store (one tab or window) made itself, is the stored one; otherwise it throws `SlideshowChangedError`
with the record as stored, and the screen shows that with the toast "Changed in another window or on
another device. Showing the latest version." (E2E-207) So a tab still showing an older version never writes
it over what another tab or window saved, and pictures another tab's import added stay referenced.
Edits with a function and the screen's own saves (which take those edits over) move the base on;
a reread does not. `ownOrder` marks pictures the user reordered. A picture's
optional `kenBurns` (`{ from, to }`, two framings as in the player's JSON: zoom 1 to
`MAX_OWN_KEN_BURNS_ZOOM` = 3, centre 0..1) is its chosen motion from the picture editor; absent, the
motion is automatic (ADR-0006). `setPictureKenBurns` validates it before it is stored
(`checkOwnKenBurns`, failing loud with the field and value); records without it need no
migration. A picture's optional `caption` is the one line shown with it in the player, stored
as `normalizeCaption` leaves the typed text (`setPictureCaption`: whitespace runs become one
space, trimmed, at most 80 characters counted in graphemes; nothing left deletes the field). A
picture's optional `durationMs` is how long it shows (whole ms, 2000 to 15000 in steps of 500)
and its optional `transition` how it hands over to the next picture (one of
`TRANSITION_CHOICES`: the player's six effects or `"cut"`); absent, each is automatic and no
transition length is ever stored (ADR-0008). A picture's optional `immichAssetId` or `fileBytes`
(a positive whole number) is its origin (ADR-0016); records without them need no migration. `setPictureDuration` and `setPictureTransition`
validate them (`checkOwnDurationMs`, `checkTransitionChoice`) and delete the field for
`undefined`; records without them need no migration. The slideshow's optional `transition` is
the default every picture without its own plays (one of `SLIDESHOW_TRANSITIONS`: a picture's
choices or `"alternate"`); absent, it is the crossfade (ADR-0010). `setSlideshowTransition`
validates it (`checkSlideshowTransition`) and deletes the field for `undefined` or
`"crossfade"`; records without it need no migration. The slideshow's optional `look` is its colour grade (one of
`SLIDESHOW_LOOKS` other than `"none"`; ADR-0044); absent, it is none. `setSlideshowLook` validates
it (`checkSlideshowLook`) and deletes the field for `undefined` or `"none"`; records without it
need no migration. The slideshow's optional `mood` is its pacing rule (one of `"calm"` or
`"lively"`, ADR-0045); absent, it is Custom. `setSlideshowMood` validates it
(`checkSlideshowMood`) and deletes the field for `undefined`; records without it need no
migration. The slideshow's optional `motion` (`"gentle"`, `"strong"` or `"none"`) is how strongly
the automatic motion moves while no mood is on; absent, it is the standard strength.
`setSlideshowMotion` validates it (`checkSlideshowMotion`), leaves a mood first and deletes the
field for `undefined`; records without it need no migration. The slideshow's optional `energyPacing` (only ever `true`, ADR-0046) has the
pictures follow the music's energy; `setSlideshowEnergyPacing` deletes it for `false`. The
slideshow's optional `repeatMusic` (only ever `true`, ADR-0047) has the playlist repeat from its
first song for as long as the slideshow lasts, instead of its pictures fitting a shorter one;
`setRepeatMusic` deletes it for `undefined`; records without it need no migration. The record's optional `durationMs` is its composed length as the player plays it, and
`durationApproximate` (only ever `true`) marks it as worked out before every song's beats were
found; both are derived, stamped on every save (an edit is written as made, then stamped by a second write) and again when a song's beats or loudness arrive
(`stampingComposedDuration`), and records without them need no migration (the estimate shows
"ca."). A picture's optional `video` (`StoredVideo`: `mediaId`, `sourceMs`,
`startMs`, `endMs`, `volume` 0 to 100 in steps of 5, `duckMusic` only ever `false`) makes it a video
slide, its picture the poster; the file lives in `videos` under `mediaId` (`putVideo`, `videoBlob`).
`setVideoExcerpt`, `setVideoVolume` and `setVideoDuckMusic` validate (`checkVideoExcerpt`,
`checkVideoVolume`, failing loud with the field and value); `MAX_VIDEO_BYTES` (1 GiB) bounds a
source at import, lowered on a device with less memory by `deviceMediaLimitBytes`
(docs/dev/library/GLISSANDO_FILE_IO.md). `mediaBytes`
measures what a slideshow's pictures (both renditions), videos and songs take, in one read-only
transaction, for the export's size estimate. `deleteSlideshow` deletes the
record and, in the same transaction, the media (videos included) no other slideshow references, those pictures'
focus and those songs' beats and loudness with it.

A picture's focus lives beside its media, not on the record: the editors save whole records
from their copy, which would erase a focus found meanwhile, and `FocusPass`'s store port cannot
write a slideshow record at all (ADR-0041). `putPictureFocus(id, { focus, detector })` checks for
the picture's media in the same transaction and keeps nothing without it, so a detection finishing
after its slideshow was deleted resurrects nothing; it writes whatever `detector` it is given, so
only `FocusPass` — which always looks with the current `FOCUS_DETECTOR_VERSION` — keeps a result
from ever regressing to an older one. `pictureFocus(ids)` returns a map in which a picture not
looked at yet is absent. A track's beats live beside its media the same way:
`putMusicBeats` keeps nothing without the music, `musicBeats(id)` is `undefined` for a track not
listened to yet.
