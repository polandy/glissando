# Accessibility

Part of the [design concept](../design-concept.md). The target is WCAG 2.2 AA for the app's
own interface; the pictures and the slideshow are the user's content. Keyboard, focus and
touch targets are in [Interaction](INTERACTION.md).

## Contrast

| What                                            | Minimum | How it is met                                                                                  |
| ----------------------------------------------- | ------- | ---------------------------------------------------------------------------------------------- |
| Text and icons that carry meaning               | 4.5:1   | `--gl-ink`, `--gl-muted`, `--gl-accent-text`, `--gl-danger-text` on ground, surface and raised |
| Large text (from 24 px, or 19 px bold)          | 3:1     | The same tokens                                                                                |
| The edge or mark that makes a control a control | 3:1     | `--gl-field-line`, `--gl-focus`, the check mark                                                |
| Text on a fill                                  | 4.5:1   | The fill's `-ink` token (`--gl-accent-ink`, `--gl-mint-ink`, `--gl-coral-ink`)                 |
| Marks over a picture                            | 4.5:1   | White on a dark veil (`--gl-photo-*`), never on the bare picture                               |

- `--gl-faint` and `--gl-line` do not reach 3:1 on purpose: they are decoration and a
  hairline. Nothing that must be read or found is drawn in them alone.
- The accent does not reach 3:1 on a light surface. It is a fill under its own ink, or an
  edge **beside** a second sign (a check, a position, a weight). It is never the focus ring
  and never text; a link uses `--gl-accent-text`.
- Disabled content is exempt from contrast, which is why it must not be the only way to learn
  something ([Interaction](INTERACTION.md) § Disabled).
- `src/styles/contrast.test.ts` holds the pairs; a new colour token adds its pair, in both
  themes.
- Colour is never the only sign: status has an icon and words, a selection a check, a chart
  part a label.

## System settings

| Setting                  | The app                                                                                                                                                                                |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Text zoom to 200 %       | Sizes and heights grow with the text; nothing is clipped or overlaps. Rows wrap, buttons stack                                                                                         |
| Reflow at 320 px         | No horizontal scrolling, except inside a picture strip or a timeline                                                                                                                   |
| `prefers-reduced-motion` | Movement becomes a fade or nothing; loops stop; the player's own transitions are content and stay, the start animation only fades ([Depth and motion](DEPTH_AND_MOTION.md))            |
| `forced-colors: active`  | Every control keeps a visible border (transparent borders turn into system colours); the focus ring is an `outline`, never a `box-shadow`; a state shown by fill alone also has a mark |
| `prefers-contrast: more` | `--gl-line` takes the value of `--gl-field-line`, `--gl-muted` the value of `--gl-ink`                                                                                                 |
| Theme                    | Light and dark from the same tokens; a pinned theme via `data-theme`                                                                                                                   |

## Screen readers

- **Structure**: one `<h1>` per screen (its heading or the current crumb), sections with
  headings in order, the header a `banner` with the breadcrumb as `nav`, the content `main`.
  Lists are lists; a grid of pictures is a list with a count.
- **Names**: every control has a name that says what it does to what ("Remove “Summer
  Wind”", "More for “Summer in the hills”"), so a list of twelve "More" buttons can be told
  apart. An icon beside a label is `aria-hidden`; an icon-only button has an `aria-label`. A
  `title` is never the only name.
- **A picture tile's name** says its number and what is chosen on it ("Picture 4, chosen
  motion, shown as a pair with picture 5"); the picture itself has `alt=""` because the app
  cannot describe it.
- **State** is in the markup, not only in the look: `aria-pressed`, `aria-checked`,
  `aria-expanded`, `aria-selected`, `aria-current="page"` on the last crumb, `aria-disabled`
  with a described reason, `aria-busy` on a region that loads.
- **Layers**: sheets and dialogs are native `<dialog>` opened modal, named by their title
  (`aria-labelledby`, the id unique per instance); a menu is `role="menu"` on a `popover`.
  The focus rules are in [Interaction](INTERACTION.md) § Focus.
- **Announcements** — one live region per kind, said once:

  | What                                   | How                                                    |
  | -------------------------------------- | ------------------------------------------------------ |
  | A toast, a mint or warn notice         | `role="status"` (polite)                               |
  | An error notice or toast               | `role="alert"`                                         |
  | Progress                               | `ProgressAnnouncer`: every 10 %, then the end          |
  | A value changed by a stepper or slider | `aria-live="polite"` on the value, or `aria-valuetext` |
  | A selection count                      | Polite, the count and what the count is of             |
  | A move in the strip                    | The new place: "Picture 4 is now number 2 of 30"       |

  Nothing announces on a timer, a hover or while the user types; a region is in the DOM
  before its text changes.

- **Language**: `<html lang>` follows the app's language, so the voice matches the words.
- **The player** is a dialog named by the slideshow's title; captions are read as each slide
  comes on; the picture area is one button that shows or hides the controls.

## Checking

- Automatic: the contrast test, the touch-target guards and the component browser tests run in
  `npm run verify` and CI.
- By hand, for a change to a flow: the keyboard alone, the screenshot at 200 % text zoom, and
  the walkthrough in [SCREEN_READER_CHECKLIST.md](../SCREEN_READER_CHECKLIST.md) for the part
  that changed.
