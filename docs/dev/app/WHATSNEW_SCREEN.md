# What's new: the screen

A section of [APP.md](../APP.md). Where the app shows the release text, and how it closes. The text
itself, and the decision which versions count as new, are in [WHATSNEW.md](WHATSNEW.md).

Code in `src/app/whatsnew/`: `create-whats-new.ts` (reads the `whatsnew.md` shipped in the build),
`whats-new.svelte.ts` (`WhatsNew`: what is new, seen or not), `whats-new-view.ts` (the notice's words),
`WhatsNewOnStart.svelte` (the notice, its list and how they close), `WhatsNewCard.svelte`,
`WhatsNewVersions.svelte`; the list's head is the shared `components/SheetHeader.svelte`.

## The notice

A quiet card on the start screen, above "Your slideshows" and below the notices about an import or
an opened file and the picture frame card. It is decided before the first paint, so nothing moves
when it appears. It never opens by itself as a window and covers nothing.

- **Only the running version is new**: "What's new", "Glissando 0.1.27 · 26 Dec" (the day of the
  build's commit, the year only when not the current one) and up to three points.
- **Versions were skipped**: "What's new since 0.1.23", "Glissando 0.1.27 · 3 updates" (every missed
  version with points), then the three newest under a heading of their own, up to three points each.
  The same form serves a running version without points after a skipped one with some.
- A point shows its bold part, without the full stop, and its place, the labels joined by " · ". The
  file holds no icons and no dates per version, so neither the notice nor the list shows any.
- **"See all 7"** counts every missed point and opens the full list; with a single point it reads
  "Read more". **"Got it"** closes.
- Up to 720 px the points stand in one column and the buttons below them, else in three columns
  with the buttons in the head.

## Where it does not appear

- On any screen but the library: the slideshow, the editors, the player, the TV remote. It waits
  for the next visit to the library.
- While the picture frame runs, which lies over the start screen.
- While the library is empty and the server library off: the hero keeps its one action, and the
  news wait. With the server library on there is no hero, so the notice shows.
- On the viewers' pages (share, TV, remote, file page, exported player): they do not hold it.
- Where the browser's storage takes no write: the notice would return on every start.

## Closing and focus

- "Got it" or Escape closes it. Escape works wherever the focus is on the library, but belongs to an
  open menu, sheet, dialog or blocking overlay first.
- It glides shut in `--gl-motion-base` and takes no taps meanwhile; with reduced motion it goes at once.
- It never takes the focus. Closed by a button, or by Escape with the focus in it or nowhere, the
  focus goes to the library's heading; a focus elsewhere stays.
- A screen reader hears "What's new in Glissando 0.1.27" once per start, not again on returning to
  the library.

## The full list

A sheet (corner from 720 px, bottom sheet below) with every point: bold part, sentence and place.

- **From the notice**: the missed versions, each marked "New" when versions were skipped, else "This
  version"; those the notice left out stand under "Earlier versions". Closing the sheet closes the
  notice.
- **From the settings**: the row "What's new" under the version ([SETTINGS.md](SETTINGS.md)) replaces
  the sheet's content with every version up to the running one that has points, the running one
  marked "This version". Back leads to the settings with the focus on the row. Without such a
  version there is no row.

## Seen

The key `glissando.whatsNewSeen` in the browser's local storage holds the last seen version, per
device and browser. It is written when the notice is closed or either list is opened, and at once
where [WHATSNEW.md](WHATSNEW.md) says so. It is never lowered: a tab still running an older version
leaves the newer one another tab stored. A storage failure is logged and never stops the app.

Cases: E2E-209 to E2E-213 (`e2e/whatsnew.spec.ts`), with a set version and release text
(`e2e/support/app-version.ts`).
