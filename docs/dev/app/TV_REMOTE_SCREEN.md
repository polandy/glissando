# The TV's remote

After "Show on TV" ([tv_remote/IN_THE_APP.md](../tv_remote/IN_THE_APP.md)) the app opens the remote as the
route `tv(slideshowId)`, one level below the screen of the slideshow the TV shows (after "Pick another
slideshow" the picked one). It controls the TV through the public remote API, as the standalone page
does ([tv_remote/REMOTE_PAGE.md](../tv_remote/REMOTE_PAGE.md)), whose stream and state logic it shares.

- **The secret** is held by `TvRemoteHolder` (one remote at a time, in the tab's `sessionStorage`,
  [tv_remote/IN_THE_APP.md](../tv_remote/IN_THE_APP.md)), never in the route, the address or the
  history. On the route without a held secret for its slideshow, the app goes to the slideshow's
  screen.
- **Layout**: the header with Back and the crumb "On TV"; below it one centred column, at most 480 px:
  a mint dot with "Showing on TV KXQM", the cover, the title, "Picture 19 of 80 · Playing" (or
  "Paused", "Finished"), the position slider with its time, previous, play or pause and next (64 px,
  round), the volume slider with its percentage, "Start over" and "Disconnect". Cover, title and
  whether there is music come from the library, not from the TV; without music there is no volume.
- **Accent**: play or pause; once finished, "Start over" instead. Play then starts over too.
- **Sliders** (`components/Slider.svelte`) send their value once let go and stay there until the TV
  reports. A value that does not arrive is dropped: when none of those sent arrive, the slider is back
  at what the TV last reported. While the TV plays, the position runs on between its reports.
- **Phone screen**: it stays on while the remote is open, where the browser can.

| State                                                | What it shows                                                                                                                                | Controls |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| Connecting, or the TV has not reported yet           | "Connecting to the TV …" in place of the dot's line                                                                                          | off      |
| The stream is lost                                   | "Connecting to the TV …", and below the controls a warn notice "The connection to the TV is lost. Trying again …"; the position stands still | off      |
| The TV is away                                       | "The TV is not there", and below the controls a warn notice how to carry on; the position stands still                                       | off      |
| The TV needs OK for sound                            | a warn notice above the controls                                                                                                             | on       |
| A command failed                                     | an error notice below the controls with "Try again", which sends it again                                                                    | on       |
| Ended: disconnected elsewhere or the session is gone | a warn notice and one accent button "Back to the slideshow"; the secret is forgotten                                                         | none     |

A notice below the controls does not move them. While they are off, the picture's line leaves out
"Playing" or "Paused": the app cannot know it then.

"Off" leaves "Disconnect" on: the server ends a session whether or not the TV is there.

- **Back** closes the stream and keeps the session and the held secret: the TV plays on. While the
  secret is held, "On TV · running" and the Share sheet's "Showing on TV <code>" on that
  slideshow's screen open the remote again, without asking for a code; connecting another TV takes
  "Disconnect" first. Every other slideshow's screen opens the sheet at its connected step.
- **Disconnect** ends the session, closes the stream, forgets the secret, returns to the slideshow's
  screen and shows the toast "Disconnected. The TV shows its code again." If it does not reach the
  server, the error notice's "Try again" disconnects.

Code: `routes/TvRemoteRoute.svelte` (loaded when first opened), `tv-remote/TvRemoteScreen.svelte`,
`tv-remote/tv-remote-connection.svelte.ts` (the live stream and the commands),
`tv-remote/tv-remote-holder.ts`; the browser's ports in `server-library/server-slideshow-sessions.ts`.
E2E-051, E2E-147, E2E-186, E2E-193 and E2E-204 cover it.
