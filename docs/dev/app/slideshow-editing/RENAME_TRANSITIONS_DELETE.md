# Rename, transitions, portrait pictures and delete

- **Rename**: ✎ turns the title into a field (at most 80 characters): Enter or leaving it
  saves, Esc cancels, an empty title falls back to the automatic one from the capture dates.
- **Transitions**: the slideshow's transition (ADR-0010) is set only in the Mood sheet's fold
  "Transitions and motion" ([MOOD](MOOD.md)); "More settings" holds no row for it.
- **Portrait pictures** (`slideshow/PortraitPicturesSheet.svelte`, ADR-0028): the info panel's
  portrait pictures row opens a modal sheet "Portrait pictures" with the state "Automatic"
  or, accent-tinted, "Chosen". Three radio tiles, each with a tiny diagram and a hint:
  "Automatic" (two consecutive portrait pictures side by side; a lone one a wide screen would
  crop a lot gets a blurred fill instead), "One at a time" (every picture shown alone; a
  mismatched one gets a blurred fill), "Fill the screen" (every picture crops to cover, as
  before: no pairs, no blurred fill). Picking "Automatic" resets the setting rather than
  storing it, since automatic is the setting's absence; the other two store at once. A note:
  "Pictures with chosen settings, or set to always alone, are
  shown alone." Then "Back to automatic" (disabled-looking and titled "Portrait pictures are
  already set to automatic" while they are; the toast "Portrait pictures back to automatic"
  with "Undo" follows) and "Done". Done, Esc or a tap on the scrim closes it; focus starts on
  the checked tile and goes back to the row.
- **More menu keys**: ↑/↓ (wrapping), Home and End move through the ⋯ menu's items; Tab or Esc
  closes it and puts the focus back on the ⋯ button. A separator sits only between non-empty groups.
- **Delete**: "Delete slideshow …" asks in a dialog, "Delete “title”?", what goes (the
  slideshow and its n pictures, not the original photos; cannot be undone), "Keep" (focused)
  and a coral "Delete"; Keep or Esc puts the focus back on the ⋯ button. Deleting first closes
  the screen's undo toast, then removes the record and the media only it uses, goes back to
  start and shows the toast "Slideshow deleted" there — also when another tab deleted it
  first. An edit to a slideshow deleted elsewhere goes back to start with the toast "This
  slideshow no longer exists."
