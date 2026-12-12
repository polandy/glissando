# Follow-ups

Part of the [design concept](../design-concept.md): where today's UI departs from it, found by
rendering the app at 390, 820 and 1280 px in both themes and by reading `src/`. One line per
item; a change that fixes one deletes its line. Paths are under `src/app/` unless they start
with `src/` or `docs/`.

## Tokens

- T1 No spacing tokens; every padding, margin and gap is raw px — add `--gl-space-*` to `src/styles/tokens.css`, then migrate.
- T2 Off-scale spacing (3, 5, 7, 9, 11, 14, 18, 22 px), e.g. `components/Notice.svelte` (11/14), `components/ChipRow.svelte` (7/10), `components/Header.svelte` (gap 9), `src/styles/base.css` `.content` (gap 22, 18).
- T3 `--gl-size-meta` (12.5 px) next to small (12) and label (13) — retire it.
- T4 Raw font weights: `components/ChipRow.svelte`, `picture-editor/ViewSwitch.svelte`, `picture-editor/MotionPanel.svelte`.
- T5 Raw radius 2/3/7/20 px beside the tokens: `components/BlockingOverlay.svelte`, `music-editor/MusicFit.svelte`, `import/PicturesProgress.svelte`, `music-editor/MusicWaveform.svelte`, `start/CardMenu.svelte` (20 px sheet).
- T6 `50%` written about 45 times — add `--gl-radius-round`.
- T7 Only `--gl-layer-bar` exists; z-index 10–50 is raw in `components/Toast.svelte`, `components/BlockingOverlay.svelte`, `components/PictureViewer.svelte`, the selection bar, the drag ghost, `player/player-overlay.css`.
- T8 No motion tokens; nine durations (0.12–0.5 s) and mixed easing; `@keyframes shimmer` defined in five files (1.4 s, `RouteSkeleton` 1.6 s), `fade` / `pulse` / `sweep` in two or three each.
- T9 Raw `text-shadow` colour in `frame/FrameCaption.svelte` and `frame/FrameLayer.svelte`; raw font sizes in `frame/FrameLayer.svelte` and `src/export-player/page.css`.
- T10 No line-height tokens.

## Layout

- L1 `components/Toast.svelte` and `sample-music/SampleMusicGrid.svelte` switch at 700 px, not 720.
- L2 Viewport queries at 480 px (`screens/slideshow/LookSheet.svelte`) and 1140 px (selection bar: `BarAction.svelte`, `SelectionBar.svelte`, `selection-clearance.css`) — make them 720/1024 or the component's own container query.
- L3 `.content` padding and gap are 24/22 and 18/16/18 — the frame says 24/24 and 16/16 (`src/styles/base.css`).
- L4 Header side padding 18/12 px (`components/Header.svelte`) against the content's 24/16: the left edges do not line up.

## Components

- C1 Focus ring: 19 components override the ink ring with the accent (2 or 3 px), which fails 3:1 on light (`src/styles/contrast.test.ts` says so): `ChipRow`, `Switch`, `RadioGroup` (offset −2), the tiles (`TransitionTile`, `LookTile`, `MoodTile`, `CardTile`, `ChapterTile`, `StripTile`), `PairSplitButton`, `ClipScrub`, `LayoutSection`, `PictureFrame`.
- C2 Menu exists four times with different sizes and keys: `MoreMenu`, `AddPicturesMenu` (no arrow keys), `start/CardMenu`, `music-editor/InfoButton` — build `Menu`.
- C3 Text field exists seven times (38 px with and without the coarse 44 px, 1.5 px accent borders, focus by border colour): `FilterField`, `CaptionField`, `ChapterSheet`, `CardTitleFields`, `TitleEditor`, `RenameDialog` — build `TextField`.
- C4 Slider exists six times (`ClipScrub`, `PictureLengthSlider`, `ClipSoundPanel`, `VolumeSection`, `CardFadeSlider` unstyled) — build `Slider`.
- C5 Progress bar exists about ten times at 8, 6, 3 and 2 px with pill and 3 px ends (`ExportRunning`, `PageRunning`, `GlissandoFileSheet`, `BlockingOverlay`, `PicturesProgress`, `ExportIndicator`) — build `ProgressBar`; the header's save line is 3 px, the search's 2 px.
- C6 Segmented control exists five times: `ChipRow`, `picture-editor/ViewSwitch`, `MotionPanel` `.keys`, `immich/BrowserTabs`, `frame/FrameSetupScreen` `.opt`.
- C7 Switch re-implemented in `picture-editor/LayoutSection.svelte`.
- C8 Round and icon buttons in five sizes (28, 32, 34, 36, 44 px) across the music editor, sample music and the viewer — three sizes remain.
- C9 Badges and pills hand-made in 44 files with five paddings (`SectionHead`, `VideoBadge`, `immich/PhotoDays`, `player/player-overlay.css`) — build `Badge`.
- C10 Choice tiles are seven local components with their own selected and focus looks — build `Tile`.
- C11 Skeleton shimmer copied in five files; empty states are all local (`NoMusicCard`, `StartScreen`, `PictureIntakeEmpty`, `immich/BrowseState`) — build `Skeleton` and an empty-state pattern.
- C12 Cards: `.card` used 15 times, about 30 files draw their own radius-large box.
- C13 Disabled opacity is 0.3, 0.45, 0.5, 0.55 or 0.6 depending on the component (`Switch`, `ViewerRoundButton`, `SampleTrackCard`, `FocusSheetFooter`).
- C14 Steppers disagree: `SecondsStepper` uses `disabled`, `music-editor/TrimSection` `aria-disabled`.
- C15 Sheet headers differ: Share has a display title and ✕; Mood and Look have an eyebrow, a pill and no ✕, only "Done".
- C16 `components/Dialog.svelte` hard-codes `id="dialog-title"`; `BlockingOverlay` and `PictureViewer` are custom dialogs, not native `<dialog>`.
- C17 The slideshow panel shows Music/Mood/Look as value-left chips on phone and label-left, value-right rows on desktop, with "automatic" under Look only on desktop.

## Interaction

- I1 Delete a slideshow: a confirm dialog on its screen ("This cannot be undone."), an Undo toast from the library card (`routes/library-card-actions.ts`) — one behaviour: the Undo toast for a device slideshow; the card's "Delete" then keeps no "…", the screen's loses it.
- I2 The toast stays 6 s also when it carries "Undo" and does not pause on hover or focus; an error toast times out too (`toast/toaster.ts`).
- I3 "Remove selection" in `immich/ImmichFooter.svelte` has neither confirm nor Undo.
- I4 Reasons for a disabled control are `title`-only (`components/ResetButton.svelte`).
- I5 The grab mark and the pair's scissors show on hover or selection only (`StripTileMarks`, `PairSplitButton`) — show them under a coarse pointer.
- I6 A new screen does not move the focus to its heading.
- I7 Four animating components have no reduced-motion form: `Switch`, `ViewerTopBar`, `ViewerBottomBar`, `frame/FrameControls`.
- I8 Hover styles are not behind `hover: hover` (five uses only).
- I9 The player's keys are implemented twice (`player/player-keys.ts`, `src/export-player/page-keys.ts`).

## Copy

- W1 The header says "Finding subjects 5/30" up to 720 px and "Looking for subjects · 5 of 30" above (`start.searchShort`).
- W2 "downscales" (`import` lead, `add.leadDownscale`) and "originals" are banned by the glossary.
- W3 Glossary breaks in the catalogue: "Reset" (`clip.reset`), "Delete chapter" / "Chapter deleted", "Caption cleared", "Back to None", "Transitions back to crossfade", "trimmed to", "Video" for a clip (`clip.badge`), "Cut on the beat", "Saved on the server", "about 8 MB".
- W4 Ellipsis in three forms: no-break space (14), plain space (23), none (11: "Loading demo…", "Measuring…").
- W5 Percent as "34 %" and "34%"; straight apostrophes in about 70 strings beside curly quotes.
- W6 Toasts end with and without a full stop ("Saved to Downloads." / "Slideshow deleted" / "Couldn't copy the slideshow.").
- W7 `docs/dev/app/SCREENS.md` still says "Fine settings", "Add media" and "Exporting … 34 %"; the app says "More settings", "Add pictures", "Saving … 34 %". The catalogue key `slideshow.fineSettings` and `FineSettings.svelte` keep the old name.
- W8 The separator in "or choose a folder · on a desktop, drop them here too" (import step 1) has uneven room around the dot at 390 px.
- W9 Dates in the strip are numeric ("01/07/2025"), on the card "2 Nov".

## Accessibility

- A1 No `forced-colors` and no `prefers-contrast` handling anywhere in `src/`.
- A2 `screens/slideshow/FocusSheetGrid.svelte`: a tile button named only by `title`.

## Process

- P1 `scripts/ux-tour` is stale ("Choose media", "Fine settings") and captures light only — refresh it and add dark and 820 px, so the checklist's screenshots come from one command.
- P2 No cheap check for raw values — a lint for raw px spacing, z-index and durations in `*.svelte` once T1, T7 and T8 are in.
- P3 `CLAUDE.md` § "Where things live" and `docs/dev/BRAND.md` do not point to the concept yet.
