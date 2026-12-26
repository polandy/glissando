# Player overlay

`player/PlayerOverlay.svelte` takes a `Slideshow` (and an `openPicture` for stored media), fills the viewport in black, starts playing
and asks for fullscreen where the browser has the Fullscreen API (a refusal is logged at debug
level). Closing destroys the player.

- Start position: the player route may carry a picture id. `app/player/play-start.ts` (`playStart`) maps it to the slide that plays it — a pair's slide for either of its pictures — and that slide's start in seconds; an unknown or skipped picture, or none, starts at 0. The overlay calls `startAt(seconds)`. The show then runs normally; Previous and the seek bar can go before the chosen picture. Starting past 0 fades the music in over `START_FADE_IN_MS` (1 s); a later seek or replay does not. After a picture fails, the show restarts at the next slide through `startAt` too, so the music fades in on every such recovery.
- A tap toggles the controls; a mouse move or a key press shows them. A tap by finger acts on what it found when the finger went down: hidden controls show and stay for the idle delay (its small `pointermove` before the `click` does not hide them again), visible ones hide. The rule is `tapReveal` in `ui-kit/controls-visibility.ts`, shared with the exported page. While playing they hide after
  2.5 s; paused or ended they stay, and so do they while keyboard focus (`:focus-visible`) is
  inside them — a Tab shows them and focuses the first, and they neither hide nor go inert until focus leaves.
  They fade in `CAPTION_GLIDE_MS` (0.3 s), the time captions glide with them; the fade is off
  with reduced motion.
- Top: close, the title with the current slide's own capture date — empty over a slide that
  carries a title or closing card (ADR-0032) — "3 / 12" counting slides (a portrait pair is one
  slide, ADR-0028) and a fullscreen button (hidden without the Fullscreen API). Bottom: the key hint (above 720 px), the seek bar with one tick per slide, the white play/pause button, "0:12 / 1:00" and the music's name.
- Captions (ADR-0007) are drawn into their slide by the player, bottom left
  (`PlayerCaption.svelte`); while the controls show, the player's `captionInset` lifts them
  above the bottom bar's controls (its height without the fade above them, `caption-inset.ts`),
  and back down when they hide, gliding there with the controls (0.3 s, CSS `ease`). They never
  sink below the screen's bottom safe area (`env(safe-area-inset-bottom)`, measured by a hidden
  probe), so a phone's home indicator stays clear; a video export has no such inset. The first
  placement after opening, and every move under reduced motion, is instant
  (`jumpCaptionInset`). A visually hidden polite live region, outside the controls, holds the
  current picture's caption for screen readers; it is empty when the player opens and filled
  right after, so the first caption is announced too.
- Keys: Space play/pause, ←/→ previous/next picture, Esc close, F fullscreen. "Previous" more
  than a second into a picture restarts it, else goes to the one before.
- The player dialog is `aria-busy` from opening until the show moves, and again while it waits
  for a picture or clip it needs; a failure ends the wait.
- At the end an "End" card offers "Again" and "Close"; it never jumps back by itself.
- A picture that fails to load shows a short message with "Close". Music the browser refuses
  to start leaves the player paused with the controls showing; play retries.

## Accessibility

The picture area is a button named "Show or hide controls"; a tap or Enter toggles the controls. Long
jobs (import, subject search, video and web page export) announce their progress through
`ProgressAnnouncer`, a hidden live region that speaks in steps of 10 %. The page language is set from
the stored setting before the first render (`bootstrapSettings`). The hand test for VoiceOver and
TalkBack is `docs/dev/SCREEN_READER_CHECKLIST.md`.
