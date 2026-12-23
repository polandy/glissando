# The recipient's page

- Caddy answers `GET /s/<token>` with `/srv/share.html` (`Cache-Control: no-cache`) and a
  `Referrer-Policy: no-referrer`. The page is the same for every token: it reads its token from
  `location.pathname` and asks `/api/share/{token}`. Everything the page needs is inline, as in
  the web page export (html_export/THE_PAGE.md), so `/s/` and `/api/share/` are the only public
  paths. Its CSP allows `connect-src`, `img-src` and `media-src` to `'self'` and `blob:`, on
  top of the export's. Unlike the web page export, which embeds only the card fonts the given
  slideshow's cards use, `share.html` is built once for every slideshow it may ever show, so it
  embeds every card font (ADR-0032) unconditionally.
- **The player** is the web page export's (`src/export-player/`), with its page data read from
  the API instead of from inline blocks. It composes the share document with the app's
  `composeSlideshow` and the given beats, in the recipient's language. `openPicture(n)` fetches the picture
  URL, and each song is fetched once into a `blob:` URL before Play is wired.
- **Language**: German when `navigator.language` starts with `de`, else English. The page's words
  come from the catalogue (`sharePage.*`), with both languages built into the page.
- **Live**: Play and "Play again" fetch the document again first. The same revision plays on
  as loaded; a new one is composed and its songs fetched before it plays.
- **States** (`<html data-state>`): those of the export page, plus `starting` (after Play, until
  the player plays), `gone` (404 `notShared`, also from a picture or song), `expired` (404 `expired`) and `unreachable` (no
  network, or a 5xx). Any other answer is a fault and shows as `error`.
  - **Start card**: the first picture behind the veil, eyebrow "A slideshow for you", the title,
    "50 pictures · 4:10 · with music", Play, and "Shared with Glissando" at the bottom — with
    the sample-music credit below it when a played song is a sample track
    (library/SAMPLE_MUSIC.md). With music, Play is named "Play with sound" and a line under it,
    with a speaker icon, says "Plays with sound"; without music it is "Play" and there is no
    line. The line stands above the phone-remote offer, "On a TV? Use your phone as the remote"
    (`sharePage.remoteOffer`), which a stylesheet hides when the viewport is at most 720 px wide,
    or in landscape at most 500 px high (a phone held sideways).
  - **An upright phone** (portrait, at most 720 px wide), while `playing` or `paused`: a chip just
    above the control bar says "Turn your phone sideways for a bigger picture"
    (`sharePage.turnPhone`). It may lie over the picture's lower edge, never over the controls,
    and is shown by CSS alone (`.turn`). It stays when the controls fade out.
  - **Loading**: after Play, "Loading the first pictures …" with a ring until the player is
    playing.
  - **A late picture**: while the player waits for a picture it hasn't prepared yet (its
    `waiting` event, until `playing`), a "Loading" chip shows at the top right.
  - **Gone**: "This link doesn't work any more" and "Whoever shared the slideshow has turned the
    link off. Ask them for a new one." No title, no picture.
    A picture answering `notShared` while the slideshow plays stops the player and shows this
    card. Songs are fetched before playing, so a song's `notShared` shows it on Play or "Play
    again".
  - **Expired**: "This link has expired" and "Whoever shared the slideshow gave the link an end
    date, and it has passed. Ask them for a new one." Like Gone, with no title and no picture;
    an expired link is a kind of gone (`ShareExpiredError` extends `ShareGoneError`), so the TV
    pairing treats both alike.
  - **Unreachable**: "Can't reach the slideshow right now", "The server it lives on isn't
    answering. It may be restarting; try again in a moment." and "Try again", which reloads the
    page.
  - A picture that fails to load (Immich no longer has it) is skipped, as in the app
    (server_library/IN_THE_APP.md).
- The app's service worker never answers `/s/` or `/api/` navigations (ADR-0005).
- The same page is the TV page at `/tv`, and offers phone control on `/s/<token>`,
  on a wide screen only
  (tv_remote/TV_PAGE.md).
- **Code**: `src/share-page/` holds the page's script (`main.ts`, which picks this page,
  `share-link-page.ts`, or the TV page), the API client (`share-api.ts`: `createShareApi` for a
  token, `createShowApi` for any base the same routes hang under; its failures as
  `ShareGoneError`, `ShareExpiredError`, `ShareUnreachableError`, `ShareMediumMissingError`), the answer's reader (`share-answer.ts`, failing loud on any field
  the share document doesn't have; pictures and songs become `pictureKey(n)` and `songKey(n)`),
  the loaded slideshow with its skips (`shared-show.ts`), the words (`share-page-words.ts`) and
  the page's own parts (`share-parts.ts`, `share-page.css`). It imports nothing from `src/app/` (a lint rule
  guards it): the QR code comes from `src/qr-code/`, the slide starts from
  `src/player/slide-boundaries.ts`. `build/share-page-plugin.ts` builds
  `share.html` into the build with `src/app/share-page/share-page-languages.ts`.
