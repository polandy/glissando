# Navigation

Routes: `start`, `settings`, `links` (a step of the settings sheet), `slideshow(id)`, `immich(albumId | null)`
(below the library for a new slideshow, below "Add media" for adding; an album below the browser), `player(slideshowId, pictureId?)`
(the optional picture the show opens at; a malformed id makes the route invalid),
`picture(slideshowId, pictureId)`, `music(slideshowId)`, `tv(slideshowId)`, `frameSetup`, `frame(albumId)` — four
levels at most (start → slideshow → add media → Immich browser → album); the player and the running picture frame are modal
layers over their slideshow or start, the settings sheet and the frame set-up screen ones over
start, the picture and music editors and the TV's remote ([TV_REMOTE_SCREEN.md](TV_REMOTE_SCREEN.md))
screens below their slideshow
(in the picture editor, ‹ and › replace its history entry with the neighbour's, so back still leads to the slideshow). `navigation/navigator.ts`:

- Every screen is one history entry; the back arrow calls history back, so it and the browser
  or phone back gesture do the same. `open(route)` pushes from the route's parent, or first goes
  back to that parent: the slideshow made from the Immich browser replaces it, so back leads to start.
  An `open()` made while that move is still landing opens from where it lands, the last one wins.
- A screen whose in-memory selection would be lost (add pictures) registers a leave guard
  with `guardLeave`. A history move away from it that `open()` did not start asks the guard with
  the destination; on `false` the navigator moves forward again over every entry the back
  popped (a refused forward move pushes the entry back) and the screen shows its discard dialog. Moves between the selecting screens pass, and an `open()` climbing down skips
  the guard.
- The header's crumbs before the current one are links to their screens (`Navigator.backTo`, so
  the leave guard applies); a crumb that names no screen is a label, not a link.
- Sheets (native `<dialog>`), menus and the picture viewer push no history entry: Android's back
  gesture closes the open layer itself and leaves the screen in place. The settings sheet is a route
  instead, and so is its Links step, which has an entry above it: back leads from the links to the settings.
- History state is validated on every read; anything unknown is the start screen.
- History never restores what is gone: after a reload, or on browser forward, the Immich browser
  returns to start (its selection lived in memory), the player to its slideshow (music needs
  a user gesture), after a reload the TV's remote to its slideshow, whose button leads back (tv_remote/IN_THE_APP.md) and the settings sheet, with its Links step, to start (a closed overlay stays closed). A history entry of a removed
  `import` route opens the library.
- **`#frame=<albumId>`** (`docs/dev/app/FRAME.md`) is the one route with a real URL, not just
  history state: opening the app on that hash goes straight to `frame(albumId)`, skipping start
  and set-up, for a link sent to a tablet or TV browser. Every other route still lives only in
  `history.state`. The hash is cleared once resolved (whether or not it ended up opening the
  frame): left in the address bar it is outside `history.state` and outside every "history never
  restores what is gone" rule above, so a later reload would replay the same deep link even after
  the user explicitly exited the frame.

## A new slideshow

Every "New slideshow" control starts the same way (`start/NewSlideshowEntry.svelte`,
`start/new-slideshow-flow.ts`): tap, choose, and the slideshow's screen is there. No step asks anything else.

- **Sources**: files on this device (always), a folder on this device (where the browser can pick one)
  and Immich (where this Glissando offers it). With files alone the tap opens the browser's file chooser
  directly; with more it opens the sheet "Where are the pictures?" (`start/NewSlideshowSheet.svelte`), a
  row per source in the style of the Share sheet, then "Either way your pictures stay where they are." and
  "Cancel". Without a connection the Immich row is disabled and ends in " · needs a connection"; with an
  Immich problem it is disabled and names the problem. A cancelled chooser changes nothing.
- **Dropped on the library** (a computer): pictures, videos or folders go through the same flow as
  chosen files (`start/library-drop.ts`); a single `.glissando` file, or any single file that is neither
  a picture nor a video, still goes to the open flow. A `.glissando` file among other files, or several of them, is left out
  with the toast "The Glissando file was left out. Drop it alone to open it." While another import runs, a
  dropped set of pictures is ignored like the disabled "New slideshow".
- **Files or a folder**: the library stays, and its "New slideshow" card (in an empty library the hero's
  button) is disabled, `aria-busy`, and reads "Bringing in your pictures …" in full ink with a mint border
  instead of greyed out; the header's button is disabled. Once the first picture is stored, the slideshow is created on
  this device without music, with an automatic title and the mood Calm; its screen opens and the rest
  comes in there ([IMPORT_WIZARD.md](IMPORT_WIZARD.md), "While the pictures still come in").
- **Its song** (ADR-0067; `start/new-slideshow-song.ts`): once the slideshow is stored, independent of
  the pictures still coming in, the suggested song is fetched in the background, under the
  conditions in [IMPORT_WIZARD.md](IMPORT_WIZARD.md), "The suggested song". Meanwhile the Music tile reads "Choosing a
  song …". It joins the open screen's editor, else the stored record, repeating and marked "Chosen for
  you", and is no undo step: removing the song is the way back. It is dropped, unmarked, if the user
  changed the music meanwhile (picking a file or a sample song counts at once). One that cannot be
  fetched leaves the slideshow silent without a message; so does a reload before it arrived. A build
  without sample music fetches nothing (E2E-194, E2E-195).
- **Left the library meanwhile**: the slideshow is created all the same and the app stays where the user
  is. The toast "Your new slideshow is in the library" with "Open" says so; while it still shows as the
  import ends, "Slideshow ready" does not replace it, so "Open" stays within reach.
- **No slideshow is made** when no chosen file can be read as a picture, or the import fails or the storage
  is full before the first picture is stored. The library says why in a coral notice with a ✕, which also goes
  when pictures are chosen again. It names each refused video with its reason, and counts only the other
  files as unreadable.
- **Left out**: once all are in, the slideshow's screen names the files and videos not taken in and says that a long
  clip is cut ([ADDING_PICTURES.md](slideshow-editing/ADDING_PICTURES.md)). A file chosen twice comes in once, without a word.
- **Immich**: the row opens the Immich browser over the library; ← leads back there. "Add n" makes the
  slideshow at once and opens its screen, on the Glissando server or on this device by the rule in
  [NEW_SLIDESHOW_HOME.md](../server_library/NEW_SLIDESHOW_HOME.md); no further step is asked.

E2E-029 and E2E-199 cover the way from Immich, E2E-190 the way with files alone, E2E-187 the sheet, E2E-188 leaving the library, E2E-189 a refused video, E2E-148 a folder
and E2E-149 a folder without pictures.
