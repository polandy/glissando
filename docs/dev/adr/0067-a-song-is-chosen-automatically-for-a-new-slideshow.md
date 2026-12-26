# ADR-0067: A song is chosen automatically for a new slideshow

**Status:** accepted

**Superseded in part:** the import wizard's music step is gone; creating a slideshow has no steps ([ADR-0069](0069-a-new-slideshow-opens-while-its-import-runs.md)).

## Context

A new slideshow is silent unless the user acts, against the product principle "Automatic first"
(`docs/dev/SCOPE.md`). Glissando comes with nine songs, but ADR-0042 fetches one only when it is
previewed or added, about 4 MB each.

| Option                                            | What the user gets                  | Cost                                                           |
| ------------------------------------------------- | ----------------------------------- | -------------------------------------------------------------- |
| Stay silent                                       | nothing happens without a tap       | most new slideshows have no music unless the user looks for it |
| Preselect a song the user must confirm            | a proposal, music only after a tap  | one more decision before the slideshow sounds                  |
| **Add a suggested song unasked, marked** (chosen) | music at once, removable in one tap | about 4 MB are fetched without an explicit tap                 |

## Decision

A new slideshow gets one of Glissando's songs, chosen by `suggestSong`
(`src/sample-music/suggest-song.ts`), in the import wizard's music step (the way from Immich) or, made
straight from files or a folder, right after it is stored:

- The pool, in this order: `before-the-world-awakens`, `morning-latitude`,
  `through-the-rain-slicked-glass`, `seven-floors-above`, `top-down-cruising`, `hold-the-frame`.
  The festive and epic songs (`arrival-at-dawn`, `where-the-mountains-meet`,
  `the-view-from-the-summit`) are never suggested.
- Online, every song of the pool is a candidate; offline, only those already on this device.
  Without a candidate there is no suggestion.
- The suggestion is the candidate the slideshows in the library use least, counted once per use;
  on a tie the one earlier in the pool.

The song is added like a tapped sample song (ADR-0042) and repeats to the end of the slideshow.
A mark "Chosen for you" shows until the user touches the music. The mark is kept on the device
only, never in a file or on a server.

## Consequences

- A slideshow made straight from files or a folder is stored without music and gets the song when
  it has arrived ([NAVIGATION.md](../app/NAVIGATION.md), "A new slideshow").
- The first use of a song fetches about 4 MB from the sample-music address without an explicit
  tap.
- A build with sample music turned off suggests nothing.
- Offline, only a song already on the device is suggested.
- The licence credit appears as for any sample song.
