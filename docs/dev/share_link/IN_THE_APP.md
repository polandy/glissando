# In the app

- **Share button** in the info panel head, right of the title: an outlined pill with the share
  icon and "Share". It opens the **Share sheet** (`screens/slideshow/share/ShareChooser.svelte`,
  hosted by `ShareFlow.svelte`): title "Share", the summary line, then up to three groups of rows (icon
  tile, title, description, chevron; the description wraps onto as many lines as it needs, the
  shared link included, and the row grows with it). A row opens its sheet in place of the chooser (the TV row excepted); Back
  in that sheet's head returns to it, Close closes the whole flow and gives the focus back to the
  Share button. The sheets are `ShareSheet` (link), `VideoExportSheet`, `HtmlExportSheet` and
  `GlissandoFileSheet`, each headed by its row's title (the link sheet: "Send a link"). Group
  "Send to someone" holds the link row (with a Glissando server; for a device slideshow only when it
  has a picture that is not a video clip, since a copy holds no clips, or while its link is on, so
  it can be turned off), then Send a video. Group "Watch together" (only where the
  cover has "On TV", tv_remote/IN_THE_APP.md) holds Show on a TV. Group "Keep or move" holds Save the
  whole slideshow, then Save as a web page. The video row carries the Apple note ("won't play on
  iPhone, iPad or Apple TV from this browser") under its text whenever the browser has no AAC
  encoder (Opus sound, ADR-0015); the chooser asks the browser when it opens, so the row says it
  before the sheet does.
- **Rows** (`ShareOption.svelte` in the chooser):
  - Link, not shared: link icon, "Send a link", "They tap it and watch in the browser. Nothing to
    install.", an accent "Best" pill, chevron.
  - Link, shared: "Link is on", "Anyone with the link can watch. Copy it, or turn it off.", a mint
    "On" pill, chevron.
  - Link, expired: "Link expired", "Turn it off to make a new one.", no pill, chevron.
  - Link of a device slideshow, not shared: as above, the text followed by " Puts a copy on your
    Glissando server first."; shared or expired, as above.
  - Video: "A file for a messenger · takes about as long as the slideshow"; it carries the "Best"
    pill when no usable link row stands above it.
  - Save the whole slideshow: "To carry on at another device, or as a backup · about <size>"
    (without the size while unknown; a server slideshow: its Immich hint).
  - Save as a web page: "One file that plays in a browser without Glissando".
  - Show on a TV: TV icon, "Your phone becomes the remote". It closes the Share sheet and opens
    the TV sheet. While this slideshow plays on a TV it reads "Showing on TV <code>" with a mint
    dot and opens the remote (tv_remote/IN_THE_APP.md).
  - **Without the server** (tv_remote/IN_THE_APP.md): the link row (server or device slideshow,
    any state) and the TV row are `aria-disabled`, dimmed, inert, and read "Needs a connection to
    your Glissando server."; titles and "On" pill stay, "Best" moves to the video row, the TV row
    loses its dot. A link that is on still works. The rows return by themselves and
    the link is read again; unread, it shows as "Send a link".
- **Share sheet** (`ShareSheet.svelte`; a dialog on desktop, a bottom sheet on the phone; closing
  its Back control and turning the link off return to the Share sheet):
  - **Making the link**: entering the sheet of a slideshow that is not shared makes the link at
    once, without an end date (`DEFAULT_SHARE_EXPIRY`), and only once the link was read as absent:
    never while it is unread, never twice, and not when the sheet was left before the reading
    answered. A link turned off is not made again until the sheet is entered again. Meanwhile a
    spinner reads "Making the link …" (role `status`), and there is no footer. If the server does
    not answer: "Try again" and "Send a video instead", which opens the video sheet. Any other
    failure: "Something went wrong" with "Try again".
  - **Shared**, top to bottom:
    - "Anyone with the link can watch “<title>” in a browser, with its music. They see nothing
      else of yours." Without music, "with its music" is left out; an expired link shows no such
      sentence.
    - The link (read-only, mono; a tap or click selects all of it) with "Copy" where the browser
      offers the clipboard, so not over plain `http:` (then "Copied" for 2 s, from the injected
      scheduler).
    - "Send …" across the sheet, the accent button, where `navigator.share` exists; where it does
      not, "Copy" carries the accent.
    - "See what they see" (a new tab) and "QR code", which shows or hides the link's QR code.
    - "Works until you turn it off.", "Works until <date>." or "Expired on <date>." (dates via
      `formatDate`, "11.10.2026" in German), "Your edits show up in the link.", and "Change".
      "Change" (`aria-expanded`) shows the end-date choice: until I turn it off, 1 day, 7 days,
      30 days (`share-expiry.ts`). The link holds only its end date, so only "until I turn it
      off" is ever preselected, for a link without one. Arrows move between the options without
      choosing; a click, Space or Enter chooses, changes the end at once and folds the group.
      The end counts from the change, by the server's clock (`expiresInSeconds`), and the address
      stays, so an expired link works again. "Change" does nothing while a request is on its way.
    - Footer: "Turn off link" (destructive text button) and "Done" (a plain button, the accent
      being "Send …" or "Copy").
  - **A device slideshow** (`DeviceCopySession`, `DeviceCopyBody.svelte`) gets its link through a
    copy (DEVICE_COPY.md); its `ShareLinkSession` asks for the remembered copy's link
    (`copyShareLinkApi`). Nothing is sent before "Make the link":
    - **Before a copy** (also for an unfinished one remembered from an earlier try): the promise,
      "This slideshow is on this device. To make the link work, Glissando puts a copy of it on your
      own Glissando server (about <size>). Nothing goes anywhere else." (`estimateLinkCopy`, worked
      out as the sheet opens), "<n> video clip(s) are left out of the link." where it has clips,
      then "Cancel" (back to the Share sheet) and the accent "Make the link".
    - **Copying**: a meter with "Putting a copy on your Glissando server · <done> of <count>
      pictures", "The link is ready in a moment. Your pictures on this device stay as they are."
      and "Cancel", which stops it and returns to the step before; Back and Close stop it too.
      What was sent is reused by the next upload.
    - **Failed**: an error notice, "Your Glissando server isn't answering. No link was made. It may
      be restarting." or, for a full server or quota, "Your Glissando server has no room for this
      copy. No link was made.", with "Try again" and "Send a video instead". After "Update the
      link" they read "Your Glissando server isn't answering. The link wasn't updated, but it still
      works as before." and "Your Glissando server has no room for the new version. The link
      wasn't updated, but it still works as before.". Another failure goes to the app's error
      report and returns to the step before; one while reading the slideshow or its size as the
      sheet opens also shows "Something went wrong." with "Try again".
    - **Done**: the link is made for the copy and the sheet shows it as above, except that "Your
      edits show up in the link." gives way to a line of its own: "Shows the slideshow as it was
      on <date>." with "Update the link", which sends the slideshow again into the same copy
      (the address stays; the meter shows meanwhile), offered only while the slideshow has a
      picture that is not a video clip. A copy the server lost meanwhile is made
      anew and gets a new link, which the sheet shows. Turning the link off deletes the copy on the
      server and forgets it.
    - **Later**: a remembered copy's link shows at once; a copy the server no longer has (404) is
      forgotten and the sheet starts before a copy. A server that does not answer that reading
      gets the notice "Couldn't read the link. …" with "Try again" and "Send a video instead".
    - **Deleted**: deleting the slideshow (its card or its screen) deletes the copy on the server,
      and its link with it (DEVICE_COPY.md, Removal).
  - **Turn off?**: "Turn off the link?", "Anyone who has it can no longer watch “<title>”. If you
    share it again, it gets a new link and this one stays off.", then "Cancel" and "Turn off
    link" (coral). Afterwards the sheet closes and a toast says "Link turned off".
  - **Home network note** (lemon), while making the link and once shared, when the app's origin is a home network
    address: plain `http:`, a `localhost`, `.local`, `.lan` or `.home.arpa` name, or a private,
    shared (100.64.0.0/10, e.g. Tailscale's), loopback or link-local IP (`isHomeNetworkOrigin`, a
    pure function). The note reads: "This link only works
    on your home network. Glissando is open at a home address here. To share with someone
    elsewhere, open Glissando through its public address and share from there."
  - **Failures**: the server not answering shows the server sheet's usual error with "Try again";
    a failed change of the end date reads "Couldn't change the link."
- **QR code**: `uqr` (MIT, no dependencies) encodes the link. It's the one new dependency,
  because QR encoding with error correction and masking is a well-specified but error-prone
  algorithm.
- `src/app/share-link/`: the session (`share-link-session.ts`, its states and the calls through a
  `ShareLinkApi` port, unit-tested with a fake), the origin check, and the sheet's parts.
- **Reading the link**: the screen of a server slideshow asks `GET /api/library/slideshows/{id}`
  for its `share` as it opens; until it answers, the row reads as not shared and the sheet says
  "Reading the link …", and entering the sheet waits for that reading. `DELETE` answering 404 `notShared` counts as turned off.
- The QR code is drawn as one SVG path in `--gl-qr-dark` on `--gl-qr-light`, dark on white in
  both themes, with medium error correction and a two-module quiet zone.
