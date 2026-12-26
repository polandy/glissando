# In the app

- **Share button** in the info panel head, right of the title: an outlined pill with the share
  icon and "Share". It opens the **Share sheet** (`screens/slideshow/share/ShareChooser.svelte`,
  hosted by `ShareFlow.svelte`): title "Share", the summary line, then up to three groups of rows (icon
  tile, title, description, chevron; the description wraps onto as many lines as it needs, the
  shared link included, and the row grows with it). A row opens its sheet in place of the chooser (the TV row excepted); Back
  in that sheet's head returns to it, Close closes the whole flow and gives the focus back to the
  Share button. The sheets are `ShareSheet` (link), `VideoExportSheet`, `HtmlExportSheet` and
  `GlissandoFileSheet`, each headed by its row's title (the link sheet: "Send a link"). Group
  "Send to someone" holds the link row (server slideshows only), then Send a video, then, for a
  device slideshow with a Glissando server, the link hint. Group "Watch together" (only where the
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
  - Device slideshow with a Glissando server: dimmed, not a button, "Save it on your Glissando
    server to send a link."
  - Video: "A file for a messenger · takes about as long as the slideshow"; it carries the "Best"
    pill when no usable link row stands above it.
  - Save the whole slideshow: "To carry on at another device, or as a backup · about <size>"
    (without the size while unknown; a server slideshow: its Immich hint).
  - Save as a web page: "One file that plays in a browser without Glissando".
  - Show on a TV: TV icon, "Your phone becomes the remote". It closes the Share sheet and opens
    the TV sheet. While this slideshow plays on a TV it reads "Showing on TV <code>" with a mint
    dot and opens the remote (tv_remote/IN_THE_APP.md).
  - **Without the server** (tv_remote/IN_THE_APP.md says when): the link row, in all three states,
    and the TV row are `aria-disabled`, dimmed, do nothing, and read "Needs a connection to your
    Glissando server."; titles and the "On" pill stay, the "Best" pill moves to the video row and
    the TV row loses its dot. A link that is on keeps working for its receivers. The rows return by
    themselves, and the link is read again then. Video, web page and file are never affected. A
    link that was never read shows as "Send a link" meanwhile.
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
