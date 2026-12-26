# End to end

- Unit and contract tests: `tv-hub` (codes, claim, lifetime and eviction on a fake clock,
  replay on connect, command routing, state validation), the HTTP layer (private and public
  routes, streams as plain sinks, redaction), the protocol readers, `tv-controller` (every
  command on a fake `PlayerControl`, picture starts, `needsTvOk`), the remote model (time
  interpolation) and the app's session.
- `deploy/test-image-library.sh`: a session made through the public API, claimed and shown
  through the private one; its stream carries `show`, a picture comes back through Caddy on the
  session's key, and a way B session answers its command with a TV that has the stream open.
- Browser tests: `share.html` at `/tv` and at `/s/<token>` against a fake API (pairing card,
  a `show` event plays, commands move the player and are reported, the QR chip), and
  `remote.html` against a fake stream (states, the scrubber, a 409).
- Browser tests of the app's remote (`tv-remote-screen.browser.test.ts`) against a fake TV: every state, the
  commands, disconnecting, leaving, phone widths in light and dark.
- Seven e2e cases (`e2e/tv-remote.spec.ts`) drive a phone page and a TV page against the fake
  server (`e2e/support/fake-glissando-server.ts`), which runs the real hub and routes in the
  test's process: way A claims by code, chooses, presses pause on the remote inside the app and the TV reports
  `paused`; Back leaves the TV playing and "Disconnect" brings it back to its code; another slideshow is picked and shown; way B opens the remote from the share page's button, plays, pauses and skips; a second phone that enters a code the first phone already claimed is answered "That code
  doesn't match a TV." while the first stays connected and shows its slideshow; the TV page closing mid-show makes the remote say "The TV is
  not there" with its controls disabled (`closeTvPage` ends the TV's streams in the hub, as a leaving client does); a code
  whose TV never connected idles out (the fake's `advanceTvTime` moves the hub's clock by
  `SESSION_IDLE_MS`), the phone's claim answers "That code doesn't match a TV." in place, and the
  code of a second TV typed into the emptied boxes connects. A
  stream is held open by `vite preview` (`e2e/support/tv-stream-plugin.ts`, registered only when the Playwright web server sets `GLISSANDO_E2E_TV_STREAM=1`), since a fulfilled
  route always ends. All test pictures are generated.
- Two more cases (`e2e/tv-entry.spec.ts`): the cover's "On TV" button and the TV's pairing
  screen at phone and tablet sizes, neither scrolling sideways.
