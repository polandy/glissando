# In the app

- **Entry**: with the server library on, the cover of a server slideshow carries a second button
  beside Play: "On TV" (a TV icon; `PlayPreview.svelte`). It is a quiet pill on the surface
  colour, so Play stays the one accent. Where the two don't fit in one line they wrap, and
  neither covers the other. A tap anywhere else on the cover plays. The start screen opens the
  same sheet when the page was opened as `/?tv=<code>` (the TV's QR code); the query is removed
  from the address after it is read, other parameters and the hash stay. A device slideshow has
  no button. Where the cover has the button, the Share sheet has a "Show on a TV" row under
  "Watch together" (share_link/IN_THE_APP.md), which opens the same sheet.
- **Held remote** (`tv-remote-holder.ts`, one at a time): once a TV shows a slideshow, the app
  keeps the secret, the TV's code and the slideshow's id as JSON under `glissando.tvRemote` in
  `sessionStorage`, never in the address or `localStorage`: a reload of the tab keeps it, closing
  the tab ends it. A value that doesn't read as these three strings counts as none.
  - On that slideshow's screen the cover's button reads "On TV · running" with a mint dot, and the
    Share sheet's row "Showing on TV <code>" with the same dot. Both open the remote
    ([app/TV_REMOTE_SCREEN.md](../app/TV_REMOTE_SCREEN.md)).
  - On another slideshow's screen both open the sheet at its connected step for that TV.
  - It is forgotten on "Disconnect" (from the sheet once the server has answered; a lost request
    keeps it), when the remote screen learns that the session ended, and when
    `show` answers `noSuchTv`. Until the app learns of an ended session, the buttons still read
    as running.
- **Without the server**: while the Glissando server cannot be reached
  (`server-library/server-reachability.ts`), the cover's button, running or not, is dimmed and
  `aria-disabled`, with "Needs a connection to your Glissando server." as its description and, on a
  press, as a toast; the
  Share sheet's TV row likewise shows that sentence (share_link/IN_THE_APP.md). Unreachable means
  the device is offline, or `GET /api/library` got no answer. The app asks it while a
  slideshow's screen is open with a Glissando server: at once, 15 s after each answer, and when the device is back online.
- **Sheet** (`TvSheet.svelte`; a dialog on desktop, a bottom sheet on the phone; closing gives
  focus back to the cover's button, or to the Share button when opened from the Share sheet):
  1. **Code**: "Show on TV", "Open <address>/tv in the TV's browser, then scan the code on the
     screen with your camera or type it here.", four single-letter boxes (upper-cased, only the
     code's letters; a pasted code fills them; Backspace in an empty box removes the letter
     before) and "It connects by itself after the fourth letter." The fourth letter, typed or
     pasted, claims the code at once; while it asks, the boxes are read-only, further typing is
     ignored and that line
     reads "Connecting …" instead. Enter does nothing. A prefilled code connects the same way; a `?tv=`
     that is not four letters opens on empty boxes. The camera isn't read in the app: the QR code
     opens the app itself.
  2. **Connected** (after a claim; `TvConnected.svelte`):
     - Opened from a slideshow: a mint notice "Connected to TV <code>", "The TV is ready.
       “<title>” starts as soon as you tap the button.", the accent button "Show “<title>” on the
       TV" (a long title wraps and the button grows), "Pick another slideshow" and "Disconnect".
       The button shows that slideshow by its id, so it works while the list is still being read.
       "Pick another slideshow" reveals the list. If the list arrives without that slideshow, the
       list takes the button's place. Where the list replaces the button, its question takes
       the focus.
     - Opened from the start screen (the list, also what "Pick another slideshow" reveals): a mint
       pill "Connected to TV <code>", "Which slideshow should the TV show?" and the server
       slideshows as cards (title, pictures · duration; no cover), the one the sheet was opened
       from selected, else the first one; "Show on TV" and "Disconnect".

     Showing posts `show`, closes the sheet and opens the remote, a screen of the app below the
     shown slideshow's ([app/TV_REMOTE_SCREEN.md](../app/TV_REMOTE_SCREEN.md)); "Disconnect" ends the TV's session and closes
     the sheet.

  3. **Errors** at their cause:
     - 404 `noSuchCode`: the boxes are emptied, focus returns to the first, and an error card
       under them reads "That code doesn't match a TV. Check the letters on the TV and type them
       again." until the next letter.
     - 429 `tooManyAttempts`: the boxes are disabled, still showing the letters, the line under
       them goes and an error card reads "Too many wrong codes. Wait a few minutes, then try
       again."; closing and reopening the sheet gives
       fresh boxes.
     - The server not answering shows the server sheet's usual error with "Try again", which
       repeats the request, and the TV stays connected; on the code step the boxes stay filled,
       and entering the fourth letter again claims again too. The list is read beside `show`,
       so neither's answer replaces the other's error; a list that could not be read is
       reported only where the list is shown.
     - A 404 `noSuchTv` on `show` says the TV was closed, back to the code step; a 404
       `notFound` (the slideshow is gone) reads the list again, and the list takes the one button's
       place.
- **Disconnecting**: closing the sheet (✕, "Disconnect", or leaving the screen) before a
  slideshow was shown on a newly claimed TV sends the public `disconnect` command, so the TV goes back to its code; a
  claim answered after the sheet closed is disconnected the same way, and any other answer that
  lands after the close changes nothing: the sheet stays closed and no remote opens. Once
  shown, the session hands the secret and the code to the holder; closing the sheet of a held TV
  leaves its session alive, and only "Disconnect" ends it.
- **Code**: `src/app/tv-remote/`: `tv-session.ts` (the sheet's steps and calls through a
  `TvApi` port, unit-tested with a fake), `TvControl.svelte` (the sheet while it is open),
  `TvSheet.svelte` with `TvCodeBoxes.svelte`, `TvConnected.svelte` and `TvSlideshowCards.svelte`, `tv-code.ts`
  (normalising typed or pasted codes, reading `?tv=`). The HTTP calls are
  `src/server-library/http-tv-client.ts` (`TvRefusedError` for the server's refusals); the
  browser wiring and the `?tv=` read are `src/app/server-library/server-slideshow-sessions.ts`.
  Words: `tvSheet.*` in `src/app/i18n/catalogue-de.ts` and `catalogue-en.ts`.
