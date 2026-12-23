# Library card menu

Every device card on the start screen carries a round ⋯ button on the cover's top-right corner
(44 px, over a scrim). It opens the card menu: a popover on wide screens, a bottom sheet up to
720 px.

- **Rename** opens a dialog on the title field. Enter saves; an empty title becomes the automatic one.
- **Duplicate** makes a copy titled "<title> copy" that shares the media; toast "Duplicated as …".
- **Save as file** runs the export job of the slideshow screen's Save.
- **Delete**, after a divider, hides the card at once and shows the toast "Slideshow deleted · Undo".
  The toast does not expire. The slideshow is removed from the store when the toast closes without Undo
  (dismissed, replaced, or the library left), so Undo only brings the card back; a tab closed while the
  toast shows keeps the slideshow
  (`routes/library-card-actions.ts`).

Server cards have no menu.
