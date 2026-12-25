# Entry points

- `buildStoredSlideshow` applies the order and title to a fresh import.
- `composeSlideshow` turns a stored slideshow into the player's JSON, resolving picture and
  music ids to URLs through an injected `SlideshowSources`; the pictures' focus comes in as a
  map by picture id (`LibraryStore.pictureFocus`), the songs' beats as a map by music id (`SongBeats`, from
  `LibraryStore.musicBeats` per song; a song not listened to yet is absent), and the songs'
  loudness (`SongLoudness`, from `LibraryStore.musicLoudness`; absent until measured, `gain` 1
  meanwhile, ADR-0040) — all three read when the player or an export starts — play never waits
  on the search for the rest.
- `slideDurationsMs` with `picturesFillMs` and `playlistBeatsMs` gives the editors the same timing: the music
  editor's lane and the picture editor's duration and transition (`beatTransitionDurationMs`)
  follow the beats as the background pass finds them.
- `pictureDurationsMs` wraps `slideUnits` and `slideDurationsMs` to give one duration per
  picture, broadcasting a pair's shared duration to both halves, for UI that shows a picture's
  own timing (the picture editor, the "add pictures" note).
- `slideshowDurationMs` sums a stored slideshow's slide durations without the beats: only the
  estimate for a record that was never stamped. Every view reads `storedDuration` instead: the
  `durationMs` stamped on the record on every save (`stampingComposedDuration`, with the beats and
  loudness the library holds), and again when a song's beats or loudness arrive. A record with
  music whose beats were not all found carries `durationApproximate`, and is shown as "ca. 1:38".
  The field is derived, so a `.glissando` file does not hold it and a record without it stays valid.
  The slideshow's screen rereads the stamp once each edit is saved and once beats are found, while
  the player is closed (`refreshDuration`).

See `docs/dev/adr/0002-transitions-inside-slide-durations.md` for why a transition runs inside
its slide's duration, and `docs/dev/PLAYER.md` for the JSON contract these functions produce.
