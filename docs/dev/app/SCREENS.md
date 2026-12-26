# Screens

- **Header** ([HEADER.md](HEADER.md)): the 56 px bar on every screen, with the export's and the
  faces-and-subjects search's progress.
- **Start** (`screens/StartScreen.svelte`): in the header a gear ("Settings", opens the
  settings sheet, [SETTINGS.md](SETTINGS.md)) and, with slideshows, "New slideshow" left of it (the gear never moves as the library loads); the large logo while the library is empty, with the
  hero line and "New slideshow"; it also shows on a first launch over a filled library, so the
  start animation always plays; under the hero's "New slideshow" a ghost button "Open .glissando
  file". With slideshows: once after an update the notice "What's new" ([WHATSNEW_SCREEN.md](WHATSNEW_SCREEN.md)), then "Library / Your slideshows" with an "Open file" button beside it and a
  card grid —
  a cover of the first three pictures (one large, two small), the title, "12 pictures · 1:00", a
  music icon and a muted "Created 2 Nov" line (the viewer's day, the year only when not the current one; a
  server card remembered offline leaves the line out) — ending in a dashed "New slideshow" card, busy while a first picture comes in ([NAVIGATION.md](NAVIGATION.md), "A new slideshow"). Device cards have a ⋯ menu ([LIBRARY_CARD_MENU](LIBRARY_CARD_MENU.md)). While the background search for the
  focus (docs/dev/library/FOCUS_SEARCH.md) has pictures of a slideshow left, its card
  adds the line "Looking for subjects · 12 of 40" (every picture already having a record:
  "Looking again · 12 of 40") over a 2 px mint hairline filling with the
  progress (`screens/FocusSearchLine.svelte`); the line and bar go once the slideshow is done. A
  slideshow done searching with pictures the pass could not look at instead keeps the line, without
  a bar: "3 pictures couldn't be looked at" (singular "1 picture couldn't be looked at"); this, too,
  goes once a later look succeeds. Both lines show the same way on a device or a server card. A status bar at the bottom
  (`pwa/StatusBar.svelte`): "Works offline · stored on this device", or what
  [Installing and offline](INSTALLING_AND_OFFLINE.md) says. A file dragged over the library shows
  the layer "Drop pictures for a new slideshow, or a Glissando file to open it"; dropped, pictures start a slideshow ([NAVIGATION.md](NAVIGATION.md)) and a lone Glissando file opens ([GLISSANDO_FILE_SCREENS.md](GLISSANDO_FILE_SCREENS.md)). With the server library on
  or offline, the library splits into "On this device" and "On your Glissando server", the
  server cards from the last list this device remembers while offline
  (server_library/IN_THE_APP.md).
- **Slideshow** (`screens/SlideshowScreen.svelte`, parts in `screens/slideshow/`): breadcrumb
  "Library / title" and a ⋯ "More" button whose menu holds "Faces and subjects …" — with a
  subtitle only once the search is done and some pictures failed ("3 couldn't be looked at"); its
  progress is background work, not the menu's — a separator and "Delete slideshow …". "Faces and
  subjects …" opens the Focus sheet (titled "Faces and subjects") (`screens/slideshow/FocusSheet.svelte`, mockup "Variant A · grid", ADR-0041): a
  bottom sheet on phone, a 440 px right panel from 720 px — a status line with the search's progress, a stacked bar and legend chips by result (filtering the grid below them, own
  motion as its own chip), a 4-column grid of the slideshow's pictures with a status dot and, on a
  chosen-motion one, a "Chosen motion" badge (a tap opens the picture editor), "Try the 3 again"
  once some failed or "Look again at all 12 pictures" otherwise (asking again at every picture,
  chosen-motion ones included: their automatic focus is still found and shown, not used for their
  motion), a hint once a motion is chosen, and where the result is kept ("Stored on
  this device." or "Shared with every device on your Glissando server."); a 16:9
  cover of the first picture, the only Play control (a tap anywhere on it plays; a "▶ Play · 0:56" pill bottom left; a server slideshow adds a quiet "On TV" pill beside it, tv_remote/IN_THE_APP.md), then the pictures in play
  order, each with its number and day-change date (one day: time), under "Sorted by capture date" or, once
  the user reordered, "Your order" (with "Drag to reorder", narrow: "Hold and drag to reorder"); right of the
  count "Add media" (narrow: "Add"; the only way in, the strip has no add tile; [ADDING_PICTURES.md](slideshow-editing/ADDING_PICTURES.md), Adding pictures). Beside it (up to 1024 px: under the play preview, above the strip's header) an
  info panel (ADR-0048, below): title with a ✎ button and, right of it, the outlined "Share" pill, date range, the Music/Mood/Look tiles, the picture length row and "Fine settings". A tile carries small
  badges bottom right: a frame for a chosen motion, a clock with "8 s" for a chosen picture length,
  a transition mark (titled with the effect, e.g. "Circle") for a chosen transition, except on
  the last picture, "shown alone" for a picture set never to pair and "blurred fill" for one
  shown whole over a blurred copy of itself; a pair shares a plate ([PORTRAIT_PAIRS.md](slideshow-editing/PORTRAIT_PAIRS.md)). Its label adds "chosen motion", "chosen picture length 8 s", "chosen transition Circle",
  "shown as a pair with picture 4", "shown alone", "over a blurred fill". The info panel and the player always use the edited picture list.
  A slideshow opened by id is looked up on the device first, then taken for a server slideshow
  (`routes/slideshow-home.ts`); a server slideshow's screen adds where it lives, its missing
  pictures and its own ⋯ menu, and its edits are saved on the server
  (server_library/IN_THE_APP.md).
- **Share** (`screens/slideshow/share/`, share_link/IN_THE_APP.md): the info panel's Share button
  opens a chooser: "Send to someone" (link, a device slideshow's through a copy on the Glissando
  server; video), "Watch together" (TV) and "Keep or move"
  (whole slideshow, web page); a row opens its sheet in place of the chooser, whose Back control returns
  to it (the TV sheet has none), and Close gives the focus back to the Share button. The file row's subtitle names the
  size (a server slideshow: its Immich hint), measured when the sheet opens, again only after its
  pictures or music changed.
- **TV remote** ([TV_REMOTE_SCREEN.md](TV_REMOTE_SCREEN.md)): controls the TV after "Show on TV".
- **Glissando file** ([GLISSANDO_FILE_SCREENS.md](GLISSANDO_FILE_SCREENS.md)): its sheet, the background export and opening a `.glissando` file.
- **Open notice**: an open's notice shows on the library ([GLISSANDO_FILE_SCREENS.md](GLISSANDO_FILE_SCREENS.md)).
- **Creating** (`import/`, [IMPORT_WIZARD.md](IMPORT_WIZARD.md)) and the **player** ([PLAYER_OVERLAY.md](PLAYER_OVERLAY.md)) open from these.
- **Picture frame** (`frame/`, [FRAME.md](FRAME.md)): a "Picture frame" card on the start screen
  while the server library is on (it can be hidden with its ✕ and is brought back in Settings),
  its set-up screen and the fullscreen running frame.

The info panel (ADR-0048, mockup option A:
`https://polandy.github.io/glissando-assets/mockups/details-panel/`) holds, top to bottom:

- **Header**: title and "date range" (stacked card: no date range). Play is the cover's alone, bar "Play from here".
- **Three tiles**, never folded: a row of three on a stacked card, three rows (label left, value
  right) in the desktop panel. Each is one button with a small label and a chevron, the value and
  a summary, and opens its sheet:
  - **Music**: "3 songs" or the song's name (middle cut with "…" past 24 characters at every
    width), with "11:20 of music" underneath when it differs from the slideshow's length.
    Without music: "None" and "Add music", or "Choosing a song …" (NAVIGATION.md). While the
    suggested song is marked, "Chosen for you" is underneath instead.
  - **Mood**: the mood's name, with one short phrase underneath ("Slow, soft", "Quick, on the
    beat", "Your settings" under Custom). The derived numbers (picture times, beats, motion,
    energy) are in the Mood sheet only.
  - **Look**: its name beside a swatch.
- **Picture length**: one row, a button ([MOOD](slideshow-editing/MOOD.md)).
- **"Fine settings"**: a toggle (`aria-expanded`), folded until opened; its state is remembered
  on the device for every slideshow. It opens Portrait pictures as a
  row (label, value, summary, chevron; the whole row opens the sheet) and Trip chapters as an
  inline switch row with a one-line helper (the slideshow-wide automatic-chapters switch), then
  storage. E2E-083: tiles up front, Fine settings folded by default, its state
  survives a reload.

Up to 1024 px wide (a container query on `.screen`) the layout stacks: the play preview, then
the panel as a compact card, then the strip's header and the strip, so Play and the first row of
tiles share a phone screen (390 x 844, with "More settings" closed or open). The card is one
title row (the title and "Share"; no eyebrow, no date range), the Music/Mood/Look tiles
shrunk to chips (icon, small uppercase label, at most two value lines; only Mood keeps its
phrase, Music "Chosen for you" or "Choosing …"), the picture length row and "More settings".
