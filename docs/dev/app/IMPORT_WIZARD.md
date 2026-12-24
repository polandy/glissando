# Import wizard

`import/ImportRoute.svelte` shows two steps under the crumbs "Library / New slideshow /
Pictures | Music" and a numbered two-step bar (a done step shows a mint check); the actions sit at the bottom. One `ImportSession`
(`import/import-session.ts`) holds the selection for the tab: leaving by the browser back
gesture (which cannot be stopped) keeps it, and "New slideshow" resumes it. With the server
library on, the pictures step starts with "Where should it live?"; a server slideshow links its
Immich photos, and is created on the server
(server_library/IN_THE_APP.md).

- **Videos** are chosen with the pictures (`video/*`, mp4, webm, mov). A video tile carries a play glyph and
  its length; "Ausschnitt" marks a clip cut to its first 5 minutes. A video the browser cannot play, or over 1 GiB or the device limit (`deviceMediaLimitBytes`), is
  refused with a red notice naming it; the rest goes on. A clip over 5 minutes gets an amber notice (the excerpt is picked in the clip editor).
- **Pictures**: a drop zone with "Choose pictures" (several files, `image/*`), "choose a
  folder", and drag-and-drop on desktop (folders read recursively). While anything is in flight, more can be picked at any time; each pick joins the
  running import as a row of a queue, and the tiles arrange like the editor's
  ([IMPORT_ARRANGING.md](IMPORT_ARRANGING.md): the queue, placeholders, order, selecting,
  moving, viewing, the keys). Then "n pictures · from – to". **Removing**: Remove in the selection bar, or Delete or Backspace on a focused tile; never
  confirmed. The toast "Picture removed" with "Undo" follows; removals while
  it shows add up ("3 pictures removed") and one Undo puts them all back. Choosing more pictures,
  discarding, or leaving the step (Next, Cancel, ←) ends the undo and dismisses the toast. A
  removed picture leaves the count and no longer counts as a duplicate; its media is cleaned up
  with the import's (`PictureIntake`, `picture-removals.ts`). Skipped files are a lemon
  notice "n files could not be read as pictures and were skipped: names. The other m pictures
  are in." (photos that could not be downloaded from Immich get their own sentence "n photos
  could not be downloaded from Immich and were skipped: names." and a picture the browser read
  but cannot decode "n pictures could not be decoded and were skipped: names." and a picture over
  the size limit "n pictures are too large and were skipped: names.", in the same notice; each
  read and each decode is tried twice (a too-large picture once) before it is skipped, and the skip is
  logged with its cause), full storage a coral one with "Choose fewer pictures" (discards and reopens the
  picker). A failed import is a coral notice "The import failed. No more pictures can be added."
  with "Start over" (discards the selection and shows the empty drop zone); the drop zone and
  "Add pictures" stay hidden until then. Its error is logged; the notice is its only message (no
  "unexpected error" toast besides). "Next" is enabled once nothing is in flight, every picture is checked (Culling) and at least one picture is stored; until then the footer says why ("12 still importing", "Checking pictures …").
  Cancel and ← with a selection ask "Discard selection?" (Keep choosing / Discard). The start
  screen's "Open file" is the one button for a .glissando file; a single one chosen or dropped
  on the drop zone opens it ([GLISSANDO_FILE_SCREENS.md](GLISSANDO_FILE_SCREENS.md)) instead of being
  imported as a picture. **Duplicates** (ADR-0016): a picture already in the slideshow being
  added to, or already taken in by this import, is skipped before it is downscaled and counts
  as done; a lemon notice per kind names them, "2 pictures are already in the slideshow and were
  skipped: names." and "2 pictures were chosen twice and were skipped: names.", each with "Add
  anyway", which takes that kind in after all. **Culling** (ADR-0024, mockup:
  https://polandy.github.io/glissando-assets/mockups/culling/): each picture stored is checked
  in a worker on its 480 px thumbnail (`src/culling/`, `import/picture-culling.ts`); once the
  downscale is done the progress reads "k / N checked for similar shots and blur …" with Cancel and the
  mint meter, and "Next" waits for it. Once every picture is checked and nothing is in flight,
  all but the sharpest of each similar group (shots of the same scene within 2 minutes of the
  group's first) and the blurry ones leave the strip for a section "Set aside
  · n" below it, with "Take all in" and "These are not in the slideshow. Take one in with +.": a
  group per similar group ("Similar · <date> <start>–<end> · the sharpest is kept", hours and
  minutes, one time when both fall in the same minute; the kept picture first with a
  mint "Kept" chip, the others "Similar"), then "Blurry"; set-aside tiles are dimmed and show
  their time to the second. A tile's + ("Take in picture from <date> at <time>", a 44 px target)
  puts it back into the strip at its capture-date place (at the end once the order is the
  user's own) and focus moves to the next +; from then
  on it is an ordinary picture (Remove removes it) and never set aside again; "Take all in" takes all
  back. Once none is left set aside, focus moves to the strip tile of the picture taken in
  last (for "Take all in", the latest of them). The slideshow never references set-aside pictures; its screen offers them once it is created
  ([ADDING_PICTURES.md](slideshow-editing/ADDING_PICTURES.md), Pictures set aside). Exact duplicates are skipped before the check, and neither
  duplicates taken in by "Add anyway" nor pictures the user moved are ever set aside. A picture the check cannot measure stays in;
  when the check worker crashes or a reply is unreadable, the pictures in flight stay in unchecked,
  the error is logged once, "Next" is not held, and the next picture starts a fresh worker. Linked photos of a server
  slideshow are not downloaded, so they are not checked. Above that box, when this Glissando offers Immich ([IMMICH.md](IMMICH.md)), a box "From
  Immich" with "Open Immich" opens the Immich browser; offline it is greyed out ("Offline — Immich
  needs a connection to your Glissando server …"), with an Immich problem it names it and offers
  "Settings". Photos added from Immich join the same import: the same progress ("n / m pictures
  being downsized …"), tiles, notices and "Next"; "From Immich" then stays in the "Add pictures"
  menu (IMPORT_ARRANGING.md).
  A photo whose original or preview Immich does not deliver (e.g. a 404 for one deleted in Immich
  after browsing) is skipped as not downloaded and the import goes on; when only its faces fail,
  it is kept without a focus (the on-device pass looks for one) and the error is logged. An Immich
  problem met on the way (e.g. a rejected key) is reported to `ImmichAvailability`, so the Immich
  box and the settings name it.
- **Music** (optional): [import-wizard/MUSIC.md](import-wizard/MUSIC.md) — picking songs or sample
  music, the picture-length choice, and how the music and pictures end (ADR-0047). The step
  also holds the **Title** field above the create actions: prefilled with a title no other
  slideshow has, Enter creates, blank falls back to it.
