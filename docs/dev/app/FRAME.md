# Picture frame

An endless, varied slideshow from one Immich album, for an old tablet or a TV browser left
plugged in on a wall or a sideboard. Mockup:
https://polandy.github.io/glissando-assets/mockups/picture-frame/. Roadmap item 9
(`docs/dev/SCOPE.md`), design rationale ADR-0030.

## Where it is offered

A "Picture frame" card on the start screen, only while `serverState.kind === "on"`
(`docs/dev/SERVER_LIBRARY.md`): the frame reads an Immich album through the same server proxy as
the rest of the server library, so it needs the server exactly as that does. The card is absent
while the server is off or unreachable (E2E-050). Where its text and its "Set up" button do not
fit side by side, the button wraps under the text, so the card never scrolls the page sideways.

The card carries a ✕ ("Hide the picture frame card") that hides it. The choice is kept in this
browser (`src/app/frame/frame-card-preference.ts`) and survives a reload. Hiding shows the toast
"Picture frame hidden. Bring it back in Settings." with "Undo". Settings has a "Picture frame"
section, again only while the server is on, with two rows: "Set up a picture frame" opens the
set-up screen, and the switch "Show the card on the start page" (sub-line "Shown above your
slideshows" or "Hidden in this browser") brings the card back. Hiding the card changes neither
the set-up screen nor the deep link below. E2E-057 hides the card, reloads, sets the frame up
from Settings and brings the card back with the switch; E2E-058 covers the toast's Undo.

## Set-up screen

E2E-047 sets up and runs a frame from the start screen and, after hiding the card, from Settings, including the regression where this
screen once rendered below the start screen, outside the viewport; E2E-048 reloads mid-way and
finds the choices kept. Fields and their defaults, all device-persisted
(`src/app/frame/frame-preferences.ts`) so the next frame opens the same way:

- **Album** — a grid of the Immich albums the server can see, each a cover thumbnail and name; no
  album chosen yet.
- **Interval** — 10 s, 30 s, 1 m or 5 m per picture; default 30 s.
- **Order** — Shuffled, Newest first or Oldest first; default Shuffled — the mockup calls the
  third choice "By date, then repeat"; "Oldest first" says the same thing more plainly and matches
  "Newest first"'s phrasing.
- **Clock** and **date and place** — shown over the running frame; both on by default. The
  switch reads "Show date and place", "When and where each picture was taken, bottom left".

A footer carries "Copy frame link" (`#frame=<albumId>`, below) and "Start frame", disabled until
an album is chosen. Waiting and errors follow `docs/dev/app/WAITING_AND_ERRORS.md`: the album
grid is a labelled shimmer while it loads; Immich unreachable is a coral notice with "Try again";
an album with no photos is a lemon notice "This album has no pictures yet." with "Back to
albums".

## Running frame

Fullscreen, no chrome by default. A tap reveals, for `CONTROLS_VISIBLE_MS` (4 s,
`src/frame/tap-controls.ts`): an exit pill (also Esc) and a bottom bar with pause/resume and
next; a further tap hides them again at once. A round that ends or is skipped while paused hands
over to the next one, which shows its first picture and stays paused until resume. The mockup's bottom bar also carries a "Settings"
button back to the set-up screen; this build omits it; exiting the frame (back to the set-up
screen) covers the same need until a dedicated in-frame settings path is worth its own screen.
The frame's `role="application"` is `aria-busy` while it has no picture to show: until the first
round plays, while a round waits for a picture, and while an ended round waits for the next one
(`src/frame/round-handover.ts`).
The clock (if on) sits top-right. The caption (if date and place are on) sits bottom-left and
describes the picture on screen: its place as the bold title and its capture date below it, in
the translator's day format ("Sat, 12 July 2025"). The place is the city Immich's reverse
geocoding gave the picture (`exifInfo.city`, read with the album's picture list), without the
country — on a frame at home the country rarely tells anything. A picture without a city shows its
date as the title and nothing below (E2E-117). The album's name is not shown: the frame shows one album, so
it would never change. Mockup: https://polandy.github.io/glissando-assets/mockups/frame-place/
(variant B, "City"). The screen is kept awake for as long as the frame
runs
(`keepScreenAwake`, `src/app/video-export/screen-awake.ts` — despite its path, generic). Ken
Burns and transitions are the player's usual automatic choices (`src/compose`); there is no
music.

## Deep link

`#frame=<albumId>` opens the frame directly on that album, skipping the set-up screen (E2E-049) —
`src/app/frame/frame-deep-link.ts` parses and builds it. It is the app's first URL-driven entry
point; every other route lives only in `history.state` (`docs/dev/app/NAVIGATION.md`), because a
picture frame is often opened once and left running, or sent to a TV browser by a link rather
than operated there. A linked album Immich no longer has shows the same "Immich isn't answering"
notice as an unreachable server (`frame.unavailableTitle`/`frame.unavailableText`); the two causes
are told apart in the log, not in the owner-facing copy, since either way the fix is the same —
check the server and the album, then exit back to set-up.

## Endless playback

The player (`src/player`) plays one fixed `Slideshow` to its end; a picture frame has no end.
`src/frame/frame-deck.ts`, `round-composition.ts` and `round-handover.ts` turn the album into a
run of bounded rounds the existing player can each play once, handed over seamlessly from one to
the next — the design and the rejected alternatives are ADR-0030. In short:

- `FrameDeck.nextRound()` returns up to `ROUND_SIZE` picture ids in the chosen order, shuffled
  (no repeat of the album until every picture has shown, and never the same picture twice in a
  row across a reshuffle) or capture-date order (oldest/newest first), cycling forever.
  `composeRound` turns one round's ids into a finite `Slideshow`.
- `RoundHandover` keeps exactly one round playing: as soon as a round starts, the next is
  created hidden and loads its first picture ahead, so it is usually ready to show by the time
  the current one ends; it starts playing at the hand-over, so every round plays from its first
  picture; only then is the old round torn down. An album with nothing to compose a
  round from (e.g. every photo removed in Immich) ends the frame with `endOfPictures`.
