# Picking while importing

"Add media" ([ADDING_PICTURES.md](slideshow-editing/ADDING_PICTURES.md)) picks and imports pictures with
`import/PictureIntakeBody.svelte`. Mockup (approved):
https://polandy.github.io/glissando-assets/mockups/import-arrange/

## Picking while an import runs

- Once something is chosen, "Add pictures" sits in the strip head, like the editor's "Add
  media" (`StripHead.svelte`), and opens the menu
  (`AddPicturesMenu.svelte`). The menu offers "Pictures and videos", "A folder" and, where
  Immich is offered, "From Immich"; also while an import runs. Each pick (files, a folder, a
  drop, an Immich selection) joins the running import as one **pick** (`PictureImport`,
  PICTURE_IMPORT.md); picks are read one after another, one file at a time, in the order
  picked.
- **The queue** shows while anything is in flight: "Importing · k of N ready" with a mono
  "n left" and the mint meter, then one row per pick in pick order: a folder, files or Immich
  glyph; its name (the folder's name, "n pictures", "Immich · n photos"); "k / n" for the pick
  being read, "waiting" for a later one, "n ✓" for a finished one. The last four rows show,
  with "n earlier picks done" above them when there are more.
- **Stopping a pick**: an unfinished row's ✕ ("Stop importing <name>") drops that pick's
  waiting files; its pictures already in stay. The toast "Stopped <name> · n pictures already
  in stay" follows (without the second part when none is in). The file being read finishes
  and is dropped. Stopping the last unfinished pick ends the import as if it had finished.
- **Placeholders**: one shimmering tile per waiting file after the stored tiles; the one being
  read shows a running mint bar. Placeholders are not focusable, cannot be selected or moved
  and carry no number.
- After the queue is empty the culling check runs as before (IMPORT_WIZARD.md, Culling); a pick
  made while it runs starts the queue again, and the cull waits for it.

## The strip

The strip is the editor's (`screens/slideshow/PictureStrip.svelte`, `SelectionBar.svelte`; a tap
selects, ADR-0039): everything in [SELECTING_SEVERAL.md](slideshow-editing/SELECTING_SEVERAL.md)
holds, on stored pictures, while the import runs. There is no arranging: no Earlier, Later, drag,
Shift+arrows or "Sort by date". The strip head's Shuffle button is shown and does nothing. The strip
head reads "Capture order"; while the import runs it adds "· new pictures are sorted in by date". The
selection bar has **View** (the picture full screen, [PICTURE_VIEWER.md](PICTURE_VIEWER.md), as do F
on a focused tile and a double-click with a mouse), Remove and Done. No title-slide tiles; the
placeholders follow the last picture. The head's button is the only add control, shown where "Add
pictures" or "From Immich" is on offer (none while adding to a server slideshow with neither). The
pictures go into the slideshow as ADDING_PICTURES.md places them.

## Keys (on a focused tile)

| Key                        | Does                                             |
| -------------------------- | ------------------------------------------------ |
| ← → ↑ ↓                    | move the focus (a single selection follows)      |
| Space, Enter               | select or deselect the tile                      |
| Ctrl/⌘+Space, Ctrl/⌘+click | select several: add or remove this tile          |
| Shift+Space, Shift+click   | select several: add the range from the last tile |
| F                          | view the tile's picture full screen              |
| Delete, Backspace          | remove the selection, else the focused tile      |
| Esc                        | deselect                                         |
