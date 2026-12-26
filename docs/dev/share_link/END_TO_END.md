# End to end

- A unit and contract suite for the repository, the handler (private and public routes,
  `forward_auth`, log redaction) and the share document.
- `deploy/test-image-library.sh`: a slideshow shared through the private API plays its document
  through `/api/share/<token>`, a picture comes back from the fake Immich through Caddy with no
  header but the allowed ones, and the same URL answers 404 once the link is turned off.
- `deploy/test-image-link-copy.sh` (sourced by it): with Immich down, a link copy's picture comes
  from the data volume with the same headers, for a link and for a TV; a crafted file name in a
  header or path reaches no other file; an unknown number, a lost file and a turned-off link answer 404.
  The list of links ([LINK_LIST.md](LINK_LIST.md)) answers under `/api/library/`, and no path tried under
  `/api/share/`, `/s/` or `/internal/` answers it.
- A browser test opens `share.html` at `/s/<token>` against a fake share API (Playwright
  routing, as Vitest browser commands in `src/share-page/testing/`) and plays a generated three-picture slideshow
  to `ended`, also with a late picture (the chip) and a missing one (skipped), plays a new
  revision on "Play again", and shows `gone` (at the start, from a picture while playing, from a
  song on "Play again") and `unreachable` (then "Try again").
- E2E-043 shares a server slideshow from the info panel, opens the link in a second page,
  presses Play and waits for `playing`, then turns the link off and sees `gone` on reload;
  entering the link sheet again makes a new link. The
  fake server (`e2e/support/fake-glissando-server.ts`) answers `/s/` with the built `share.html`
  and the public API from its own state, the pictures straight from the fake rather than through
  Caddy. All test pictures are generated.
- E2E-203 makes a device slideshow's link beside the fake server: the row's copy note, the sheet
  before a copy with nothing sent, "Make the link", the link with "Shows the slideshow as it was
  on …" and a link copy of two pictures, then plays it in a second page. E2E-204 turns that link
  off, which removes the copy, and checks the sheet before and after the copy for sideways
  scrolling at 320 and 412 px, light and dark. The fake keeps a link copy's pictures by hash;
  WebKit hands Playwright no uploaded Blob body, so there it serves its own photo.
- E2E-214 makes a device slideshow's link, clears `glissando.linkCopies`, finds the link in Settings →
  Links, copies it, plays it in a second page, turns it off, sees the list empty and the second page
  say `gone` on reload. E2E-215 goes back from the list to its row by history and by Back, closes both
  with Close, and checks Settings and three links for sideways scrolling at 320, 360, 390, 744 and
  1194 px, light and dark. E2E-216 goes offline: the row waits, an open list keeps its links with
  "Turn off link" disabled, and both return with the connection.
- E2E-089 opens the info panel's Share button on a server slideshow, opens each chooser row's
  own sheet and returns with Back, then saves the Glissando file and closes, with the focus back
  on the Share button.
- E2E-160 shares a server slideshow, sets its link to 7 days behind "Change" (checking the open
  choice for sideways scrolling at phone and tablet sizes, light and dark), opens the link in a
  second page (`start`), moves the fake share clock on by seven days and sees the
  `expired` card ("This link has expired") on reload, with no Play button.
- E2E-170 opens a shared slideshow with music and sees the start card's eyebrow, "Play with
  sound" and "Plays with sound", with no sideways scrolling, then presses Play.
- E2E-172 opens a shared slideshow with music on a phone: no remote offer on the start card, and
  once paused the turn hint, with no sideways scrolling; at 1194×834 the offer shows and the hint
  does not.
