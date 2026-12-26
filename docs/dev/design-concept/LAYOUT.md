# Layout

Part of the [design concept](../design-concept.md).

## Breakpoints

Two breakpoints, three widths. They are CSS literals (queries cannot read custom properties),
so these numbers are the only ones allowed.

| Name   | Width        | Layout                                                              |
| ------ | ------------ | ------------------------------------------------------------------- |
| narrow | up to 720 px | The phone layout: one column, bottom sheets, bottom bars            |
| medium | 721–1024 px  | Wider gutters and grids; panels still stack under the main content  |
| wide   | from 1025 px | A side panel beside the main content; sheets become centred or side |

- A screen is a query container (`.screen`, `container-type: inline-size`); screen content
  reflows with `@container (max-width: 720px)` / `(max-width: 1024px)`.
- A layer in the browser's top layer (sheet, dialog, menu, toast) cannot see that container and
  uses `@media` with the same two numbers.
- A component may reflow on its **own** container width when its content needs it (a grid that
  drops a column). It then is its own query container and the number sits next to the rule with
  a comment saying which content forces it. It never uses a viewport query for that.
- One exception: the header (`components/Header.svelte`), not its own container, queries the
  screen's with `(max-width: 359px)`. Below 360 px two progress rings and the library's buttons
  leave the wordmark no room ([Patterns § Header](PATTERNS.md#header)).
- The TV page and the running picture frame are ten-foot surfaces with their own scale
  (`share-page/tv-page.css`); they are outside this table.
- Reference devices: Pixel 9 Pro (412 × 915 CSS px) and 390 × 844 for the phone, 820 × 1180
  for a tablet, 1280 × 800 for a desktop. Every width between them must look right; 320 px is
  the smallest width that must work without horizontal scrolling.

## The screen frame

Top to bottom, on every screen:

1. **Header**, 56 px, sticky, surface colour with a hairline below
   ([Patterns](PATTERNS.md) § Header). Side padding 16 px narrow, 24 px from medium.
2. **Content**, the only scrolling region. Padding 16 px narrow, 24 px from medium; the gap
   between its sections is the same value (16 / 24). Content takes the full width; text blocks
   cap at 60 ch.
3. **Bottom bar**, optional and sticky: a screen's actions, the selection bar or the status
   bar. At most one at a time; a toast rises above it.

A screen is `min-height: 100dvh`; nothing depends on `100vh`.

## Grids

| Grid                    | narrow                      | medium                  | wide                       |
| ----------------------- | --------------------------- | ----------------------- | -------------------------- |
| Library cards           | 2 columns                   | `auto-fill`, min 230 px | `auto-fill`, min 230 px    |
| Picture strip           | 3 columns                   | 6 columns               | `auto-fill`, min 120 px    |
| Slideshow screen        | cover, panel, strip stacked | the same, stacked       | main column + 300 px panel |
| Editor (music, picture) | stacked, settings below     | two columns             | two columns                |
| Tiles in a sheet        | 2–3 columns                 | 3 columns               | 3 columns                  |

- Grid gaps: 8 px between picture tiles, 16 px between cards (12 px narrow), 24 px between a
  main column and its side panel.
- A library card has one frame: its cover reaches the card's edges, the menu button on its corner.
  Its content never grows past the card, however narrow the cell.
- On a narrow library card the name stays on one line with an ellipsis, the facts wrap to a
  second line, and the server chip on the cover shows its whole word.
- Up to 360 px wide, a library card reserves two lines each for its facts and its date, so it is
  as tall as its loading skeleton whether or not they wrap. Both set the text block in
  `--gl-leading-tight`; the skeleton also keeps the screen's padding, so its cards are as wide as
  the loaded ones.
- A picture tile is 4:3, a cover and a preview 16:9; pictures are cropped to the tile
  (`object-fit: cover`), never stretched.
- Numbers that change (times, counts, dates) are set in the mono font with tabular figures and
  right-aligned in rows, so a running value never moves its neighbours.

## Density and alignment

- One left edge per screen: titles, section heads, cards and strips start on the content
  padding. Inside a card the padding is 16 px.
- Related controls sit 8 px apart, a label and its control 6 px, groups 16 px, sections 24 px
  (16 px narrow). Anything else comes from the spacing scale ([Tokens](TOKENS.md)).
- Under a coarse pointer two targets need 8 px between their visible boxes, so the invisible
  44 px pads do not overlap ([Interaction](INTERACTION.md)).
- A row is one line of height 44 px or more: label left, value right, a chevron when it opens
  something. A second line is muted helper text, at most two lines.

## Layers on a screen

| Layer            | narrow                                  | from medium                            |
| ---------------- | --------------------------------------- | -------------------------------------- |
| Sheet            | bottom sheet, full width, max 85 % high | centred 520 px, or a 440 px side panel |
| Dialog           | centred, 16 px from the edges           | centred, max 400 px                    |
| Menu             | bottom sheet when it has over 4 items   | popover at its button, min 220 px      |
| Toast            | bottom, 12 px from the edges            | bottom right, max 440 px               |
| Blocking overlay | centred box, max 380 px                 | the same                               |

A modal sheet makes the page behind it inert, so a sheet whose edits offer Undo takes the toast
into itself ([Mood](../app/slideshow-editing/MOOD.md)).

The stacking order is in [Depth and motion](DEPTH_AND_MOTION.md) § Layers.

## Platform variables

Glissando is its own PWA and lives in no host UI; the platform reaches it through these:

| Variable                             | Rule                                                           |
| ------------------------------------ | -------------------------------------------------------------- |
| `env(safe-area-inset-*)`             | Every sticky bar, bottom sheet, toast and the player pad by it |
| `100dvh`                             | Screen and overlay heights; never `100vh`                      |
| `prefers-color-scheme`, `data-theme` | The theme ([app/THEMES.md](../app/THEMES.md)); tokens only     |
| `color-scheme`                       | Set with the theme, so native controls and scrollbars follow   |
| `<meta name="theme-color">`          | The plum brand colour for the installed app's title bar        |
| `prefers-reduced-motion`             | [Depth and motion](DEPTH_AND_MOTION.md) § Motion               |
| `pointer: coarse`, `hover: hover`    | Touch targets and hover styles ([Interaction](INTERACTION.md)) |
| `forced-colors`, `prefers-contrast`  | [Accessibility](ACCESSIBILITY.md)                              |
| `display-mode: standalone`           | Only to hide the install hint; never a different layout        |
