# Tokens

Part of the [design concept](../design-concept.md). The source is `src/styles/tokens.css`; a
component uses a token, never a raw value, not even as a fallback
([CODING_PRINCIPLES.md](../CODING_PRINCIPLES.md) §4). **new** marks a token this concept decides
and `tokens.css` does not hold yet.

## Colour

The palette is "studio": neutral surfaces with a slight plum tint. The full table with every
hex value is [BRAND.md](../BRAND.md) § Colours; the roles are:

| Role           | Tokens                                             | Use                                             |
| -------------- | -------------------------------------------------- | ----------------------------------------------- |
| Ground         | `--gl-ground`                                      | The page                                        |
| Surface        | `--gl-surface`, `--gl-raised`                      | Bars, cards, sheets; a cell inside a surface    |
| Text           | `--gl-ink`, `--gl-muted`                           | Text and icons; secondary text                  |
| Decoration     | `--gl-faint`, `--gl-line`                          | Placeholder marks and hairlines, never text     |
| Control edge   | `--gl-field-line`                                  | Border of a field, switch track, empty mark     |
| Hover          | `--gl-hover`                                       | Hover fill, an empty meter, a pending tile      |
| Accent         | `--gl-accent`, `-hover`, `-ink`, `-tint`, `-line`  | Main action, playhead, selected, "Chosen"       |
| Accent text    | `--gl-accent-text`                                 | A link in running text                          |
| Focus          | `--gl-focus`, `--gl-focus-ring` (`-photo`)         | The focus ring (the ink); see § Focus ring      |
| Done, progress | `--gl-mint`, `-ink`, `-tint`                       | A finished step, a running bar, "On"            |
| Warning        | `--gl-lemon`, `--gl-warn-icon`                     | A warning notice and its icon                   |
| Error, danger  | `--gl-coral`, `-hover`, `-ink`, `--gl-danger-text` | Error notice, destructive button and menu label |
| Searching      | `--gl-searching`                                   | The background search for subjects only         |
| Inverse        | `--gl-inverse-*`                                   | Selection bar and toast, flipped to the ink     |
| Over a picture | `--gl-on-photo`, `--gl-photo-*`, `--gl-cover-*`    | White marks on a dark veil, both themes         |
| Player         | `--gl-player-*`                                    | The black player, the same in both themes       |
| Behind a layer | `--gl-backdrop`                                    | Under a sheet, dialog or blocking overlay       |

Rules:

- Light is the root, dark replaces the theme-dependent values; a component never asks which
  theme is on. A new colour is a token with a value in both themes and a line in the contrast
  test (`src/styles/contrast.test.ts`).
- Status colours are fills, borders, icons and tints mixed into the surface, never body text.
  Text on a status fill uses its `-ink` token.
- Selected is the accent (edge, tint, check mark); focus is the ink. The two never share a
  colour, so a focused item and a selected one can be told apart.
- A tint is a `color-mix` of a token into the surface, defined as its own token, never mixed
  in a component.

## Focus ring

One ring, drawn as `outline: var(--gl-focus-ring)` with `outline-offset: var(--gl-focus-offset)`
(2 px each, `--gl-focus-width`); `base.css` gives it to every `:focus-visible`, and a component
that redraws it uses the same tokens. Over a picture, in the viewer and on the TV page the ring
is `--gl-focus-ring-photo` (white) on `--gl-focus-band-photo`, a box-shadow of
`--gl-focus-band` that keeps 3:1 over any picture. `src/styles/focus-ring.test.ts` lists every
file that draws a ring and checks it against each surface it sits on, in both themes.

## Spacing

The scale is the values the app already uses most; a token is named by its pixel value.
Components still written in raw px move to it as they are rebuilt ([Follow-ups](FOLLOW_UPS.md) T1).

| Token           | px  | Typical use                                       |
| --------------- | --- | ------------------------------------------------- |
| `--gl-space-2`  | 2   | Between a title and its meta line                 |
| `--gl-space-4`  | 4   | Inside a badge; icon to tight label               |
| `--gl-space-6`  | 6   | Label to control; icon to label, small button     |
| `--gl-space-8`  | 8   | Between related controls; icon to label; tile gap |
| `--gl-space-10` | 10  | Row padding, vertical; between dialog actions     |
| `--gl-space-12` | 12  | Card gap on a phone; notice and menu padding      |
| `--gl-space-16` | 16  | Card padding; content padding and gap, narrow     |
| `--gl-space-20` | 20  | Dialog and sheet padding                          |
| `--gl-space-24` | 24  | Content padding and gap from medium               |
| `--gl-space-32` | 32  | Around an empty state                             |
| `--gl-space-40` | 40  | Around the start screen's hero                    |

Odd values (3, 5, 7, 9, 11 px) and 14, 18, 22 px are off the scale: use the neighbour. Control
heights are sizes, not spacing: 30 (small), 38 (default), 44 px (large, and every target under
a coarse pointer, `--gl-hit-min`).

## Type

Fonts and their roles are [BRAND.md](../BRAND.md) § Type: Instrument Sans for everything
operated and read, Bricolage Grotesque for titles, Geist Mono for running numbers, Baloo 2 for
the wordmark alone.

| Token                           | px      | Role                                          |
| ------------------------------- | ------- | --------------------------------------------- |
| `--gl-size-caption`             | 11      | Uppercase eyebrow, badge; never a sentence    |
| `--gl-size-small`               | 12      | Meta line, helper text under a control        |
| `--gl-size-label`               | 13      | Field label, small button, secondary row text |
| `--gl-size-body`                | 14      | Body, buttons, rows                           |
| `--gl-size-button-large`        | 15      | The large button                              |
| `--gl-size-title`               | 16      | A card's or row's title, dialog title         |
| `--gl-size-name`                | 17      | A slideshow's name on its card                |
| `--gl-size-panel-title`         | 22      | Sheet and panel title                         |
| `--gl-size-heading` (`-narrow`) | 26 (23) | Screen heading                                |
| `--gl-size-display`             | 34      | The hero line on the empty start screen       |

- `--gl-size-meta` (12.5 px) is retired into `--gl-size-small`: three sizes within one pixel
  do not read as a hierarchy.
- One size is fluid: the TV page's pairing code, `clamp(48px, min(16vw, 30vh), 320px)`, as
  large as the screen allows so it reads from the sofa ([TV page](../tv_remote/TV_PAGE.md)).
- Weights: regular 400 for text, medium 500 for values and labels, semibold 600 for buttons
  and titles in the UI font, 700 only in the display font. Always by `--gl-weight-*`.
- Line height — **new**: `--gl-leading-tight` 1.2 (titles, a library card's text block), `--gl-leading-ui` 1.35 (labels,
  rows, buttons with two lines), `--gl-leading-text` 1.5 (helper text, leads, notices).
- Text never goes below 11 px and a sentence never below 12 px; the app follows the browser's
  text zoom to 200 % without clipping ([Accessibility](ACCESSIBILITY.md)).

## Radius

| Token               | px  | Use                                                  |
| ------------------- | --- | ---------------------------------------------------- |
| `--gl-radius-tiny`  | 3   | Swatches, the prepare screen's squares, slider ticks |
| `--gl-radius-small` | 6   | Badges over a picture, a key cap                     |
| `--gl-radius-tile`  | 8   | Picture tiles, menu items                            |
| `--gl-radius`       | 10  | Buttons, fields, notices, rows, chips                |
| `--gl-radius-large` | 14  | Cards, panels, dialogs, sheets, toasts, menus        |
| `--gl-radius-pill`  | 999 | Pills, progress bars, the switch                     |
| `--gl-radius-round` | 50% | **new** — round buttons, dots, the spinner           |

A nested shape takes the next smaller radius than its container. No other value.

Elevation, layers and motion: [Depth and motion](DEPTH_AND_MOTION.md).
