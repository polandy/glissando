# Step 1 — the picture import

`PictureImport` processes the picked files one at a time (memory stays bounded on phones) and
publishes a state with the Svelte store contract:

- `total` counts accepted picture files, `done` the processed ones (stored or unreadable), so
  progress "done of total" reaches total. More files can be added at any time; they append.
- Each `add` (and each Immich selection) is one **pick** with a name and a kind (files, folder,
  Immich); `picks` lists them in pick order with their own `total` and `done`. `stop(pickId)`
  drops the pick's waiting files from the queue and from `total`; stored pictures stay, and the
  file in flight has its download aborted (the signal `PictureSource.read` gets) and is dropped.
  `stopAll` does so for every unfinished pick; `cancel` too, and clears the state.
- `pictures` lists the stored pictures in capture-date order as they arrive.
- **Storage full** (`QuotaExceededError`): the import stops, keeps what is stored, drops the
  remaining files from `total` and reports `storageFull`. Adding files again tries again.
- `skipped` names each skipped file with its reason (_unsupported_, _unreadable_, _not
  downloaded_, _alreadyIn_, _chosenTwice_, and for a video _videoUnplayable_, _videoTooLarge_,
  _videoTooShort_); a duplicate counts as done.
- A **video** file (`video/*`) is stored as a picture carrying a clip (`docs/dev/player/VIDEO_SLIDES.md`):
  its bytes go to the library's video store (`putVideo`), its poster (the frame at the excerpt's
  start, decoded with mediabunny as WebKit paints a `<video>` into a canvas black, else drawn from
  the element after a seek there) runs through the picture pipeline, and its claims cover the
  video's media id. Culling
  skips it: a video is never removed as a blur or a duplicate.
- **Black posters** of video slides stored earlier (drawn from an unseeked `<video>`) are rebuilt
  at every start (`rebuildBlackPosters`): a video slide with the grey colours of an all-black
  picture whose stored poster samples black gets a new poster from its stored clip, made as an
  import makes one, with new colours and size; its focus is looked for again. A clip whose first
  frame is black too keeps its poster; a clip that fails is logged and tried at the next start.
- **Cancel** aborts the file in flight's download, reads no further file and clears the state.
- Any other error ends the import as `failed`; it is never swallowed: `settled()` rejects with
  `PictureImportFailedError` (the error as its `cause`), which the app logs and shows as the
  failed state only. The abort of a file cancelled or stopped in flight is no error; any other
  error of a file cancelled in flight fails nothing and rejects as itself,
  so the app reports it. A failed import takes no more files until it is cancelled, which starts
  it over.
