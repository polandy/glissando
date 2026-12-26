# Remove, select and reorder

- **Remove**: "Remove" in the selection bar, or Delete/Backspace on a focused tile — never
  confirmed; a tile has no ✕ of its own, with a mouse or with touch. The drag grip is for a
  mouse only (`(hover: hover) and (pointer: fine)`): shown on hover and on the selected tile.
  A toast "Picture removed" with "Undo" follows; removals made while it is
  shown add up ("3 pictures removed") and one Undo puts them all back where they were. Any move
  ends that batch and dismisses the toast, so Undo never puts pictures back at positions that
  shifted meanwhile; leaving the screen dismisses it too. While the toast shows, the removed
  pictures' media, a video slide's clip included, is claimed against the clean-up (`docs/dev/LIBRARY.md`). The last picture stays: "Remove" looks disabled but stays focusable and clickable (`aria-disabled`), and it and
  Delete answer with the toast "The last picture stays. To get rid of it, delete the whole
  slideshow.", keeping the selection.
- **Select and reorder** (mockup:
  https://polandy.github.io/glissando-assets/mockups/move-together/): a tap on a tile selects
  it (outlined in the accent, its number badge in the accent; another tap deselects) and opens
  the selection bar at the bottom — "Picture 3 of 12" (a polite live region, so every move is
  announced; visually hidden below 1140 px, where the bar spans the width), then every action
  with its label always visible (mockup:
  https://polandy.github.io/glissando-assets/mockups/ux-p5-p6-slideshow-screen/, variant A;
  `BarAction.svelte`). At 1140 px and wider they sit inline, the icon beside its label: ◀
  "Earlier", ▶ "Later", 👁 "View" (accessible name "View full screen"; opens the picture full
  screen, [PICTURE_VIEWER.md](../PICTURE_VIEWER.md)), ✎ "Edit" ("Edit picture"; opens the
  picture editor, [PICTURE_EDITOR.md](../PICTURE_EDITOR.md)), "Insert chapter before"
  ([TRIP_CHAPTERS.md](TRIP_CHAPTERS.md)), ⇄ "Move to …", 🗑 "Remove" (named with the count,
  "Remove 3 pictures"), and "Done" in the accent. Below 1140 px the bar has two rows: the count ("Picture 3 of 12", or the chip
  with the range for several) on the left and "Done" on the right, then every action, the icon over
  its label, the buttons equally wide, every target at least 44 px (the coarse-pointer pad
  extends the hit area of a button narrower than that). The actions take one line where all fit
  at their narrowest (the bar 112 px high), otherwise two even lines, the first taking the odd
  one (the bar 168 px high; `action-lines.ts`). The actions are Earlier, Later, View and Edit (one
  picture, only), Insert chapter before (one picture, only; labelled "Chapter"), "Move to …"
  (labelled "Move"; with a selection, only), "Split" or "Pair again" (one picture of a pair,
  or an alone one that would pair; SCREENS.md) and Remove. Earlier, Later and Move to are absent while adding. There is no "More" menu. The
  labels are never cut off at 360 px, and no action ever scrolls off-screen. The full names stay the accessible names. Earlier and Later look disabled at the ends but stay focusable
  (`aria-disabled`). "Move to …" opens a small dialog (`MoveToSheet.svelte`) with the choices
  Start, End and "Before picture …" (a − N + stepper from 1 to the picture count, starting at
  the selected picture's number) and "Move"; the selection stays and the moved tile scrolls
  into view. The adding bar ([IMPORT_ARRANGING.md](../IMPORT_ARRANGING.md)) keeps its own
  actions (Earlier and Later as icons with a tooltip, View and Remove in words) and has no
  "Move to …". The bar is drawn inverse to the
  screen (dark on the light theme, light on the dark one), with "Done" in the accent and
  Remove's icon in the danger colour, so it stands out in either theme (mockup:
  https://claude.ai/artifact/6a6E2dqYM52hUkjCek4CLE, variant B). At the ends Earlier
  or Later looks disabled but stays focusable (`aria-disabled`) and does nothing. While the
  bar shows, the content keeps room below it for the bar, and the selected tile scrolls clear
  of it. The bar's buttons highlight on hover only where the pointer hovers. With a mouse, a
  double-click on a tile opens the picture editor too.
- **Shuffle** (mockup: https://polandy.github.io/glissando-assets/mockups/shuffle/, variant A):
  "Shuffle" in the strip header, left of "Select", puts every picture in a new random order. It
  never returns the order it started from, and with one picture it is disabled. The order is
  stored like any manual one, so the order line reads "Your order" and the player and the
  exports use it. The tiles glide to their new places (not with reduced motion), and a toast
  "12 pictures shuffled" with "Undo" follows. Undo brings the order from before the shuffle back, leaving edits made since (a
  caption) alone; a newer toast replaces it, and leaving the screen dismisses it. The random
  source is injected into the editor (`SlideshowEditorPorts.random`).
- **Sort by date** (mockup: https://polandy.github.io/glissando-assets/mockups/restore-date-order/, variant A):
  "Sort by date" in the strip header, between "Shuffle" and "Select", is shown only while the
  order is the user's own (after a shuffle or any manual move). It puts every picture back in
  capture-date order (`orderByCaptureDate`; manual moves go too) and ends the own order: the order
  line reads "Sorted by capture date", automatic chapters are back on and pictures added later are
  sorted in by date. A toast "12 pictures sorted by capture date" with "Undo" follows; Undo brings
  the own order from before back, leaving edits made since (a caption) alone. It shares the
  shuffle's undo: a newer toast replaces it, and leaving the screen dismisses it. E2E-110
  covers showing, sorting, the Undo and the stored order after a reload.
- **Strip header on a phone** (screen below 720 px): Shuffle, Sort by date, Select and Add take a row of their
  own (wrapping to a second line when they do not fit) under the eyebrow and the picture count, and the order line follows below them, so a long
  label (German) never squeezes out the eyebrow.
