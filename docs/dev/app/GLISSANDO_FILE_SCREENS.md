# Glissando file: sheet, export and opening

- **Glissando file sheet** (`share/GlissandoFileSheet.svelte`): name, facts, size and "Save file",
  which starts the export below; then progress, "Saved to Downloads." with "Done", or "Try again".
  Saving is disabled while another slideshow exports.
- **Export** (`glissando-file/export-job.ts`): runs in the background, one at a time; the app
  stays usable, also on other screens. While it runs, the chooser's file row reads
  "Exporting … 34 %" (for another slideshow: "Once the running export is
  done"). At the end the browser downloads "title.glissando" and the toast "“title.glissando”
  downloaded · 184 MB" follows. A device out of storage or memory ends it with the coral toast
  "Export failed: not enough storage on the device." and "Try again"; any other failure is an
  unexpected error.
- **Open a .glissando file** (`glissando-file/open-flow.ts`): from the library ("Open file",
  the hero's button, a drop), import step 1 ([IMPORT_WIZARD.md](IMPORT_WIZARD.md)), or a double-click on the file on the desktop
  ([INSTALLING_AND_OFFLINE.md](INSTALLING_AND_OFFLINE.md)). It blocks under the overlay "Opening
  slideshow …" with a bar, the line "Checking file …", then "Picture 12 of 48", then "Music",
  the file name and "Cancel". Then the new slideshow's screen opens with the toast "“title”
  opened", or, when the title was taken, "Opened as “title (2)”, “title” stays unchanged."
  Cancel ends with the toast "Opening cancelled, nothing saved." A refused file is a coral
  notice with a ✕ at the top of the screen it was opened from, gone when that screen is left:
  - foreign: "“name” is not a Glissando slideshow." — "Choose another file" and, in the
    library, "New slideshow";
  - damaged or incomplete: "“name” is damaged." — "Choose another file";
  - newer: "“name” comes from a newer Glissando version." — "Reload app";
  - too large: "Not enough storage." with "needs 2.1 GB, this device has 640 MB free" (without
    the numbers where the browser cannot tell the free space) — "Choose another file". A
    storage running full while writing ends the same way, after everything written is removed.
