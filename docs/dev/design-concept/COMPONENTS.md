# Components

Part of the [design concept](../design-concept.md). Controls and their states; containers and
feedback are in [Patterns](PATTERNS.md). Each is one shared component (or `base.css` class); a
screen never styles its own copy. **new** marks a component the app has only as local copies
today ([Follow-ups](FOLLOW_UPS.md)); its first user builds it in `src/app/components/`.

## States every control has

| State    | Look                                                                                                                                                |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Default  | As listed per component                                                                                                                             |
| Hover    | Fill moves one step (`--gl-hover`, or the `-hover` token); only under `hover: hover`                                                                |
| Focus    | The one ring: 2 px `--gl-focus`, offset 2 px; over a picture or the player 2 px white (`--gl-on-photo`) with a dark edge. Shown on `:focus-visible` |
| Active   | Pressed: the hover fill, no movement. Selected / on: accent edge or tint plus a mark                                                                |
| Disabled | Opacity 0.45, no hover, default cursor ([Interaction](INTERACTION.md) § Disabled)                                                                   |
| Loading  | The control keeps its size; its label changes to the "…" form with the ring before it                                                               |
| Error    | Coral edge and an alert icon; the message is ink text below ([Patterns](PATTERNS.md))                                                               |

Empty belongs to containers ([Patterns](PATTERNS.md) § Empty). A state is never colour alone:
selected has a check, an error an icon, "on" a position.

## Button (`.btn`)

| Variant             | Look                                         | Use                                      |
| ------------------- | -------------------------------------------- | ---------------------------------------- |
| default             | Surface fill, hairline border, ink, semibold | Any secondary action                     |
| `.primary`          | Accent fill, accent ink                      | The one main action of the view          |
| `.ghost`            | No fill or border, muted text                | Cancel, Back, reset, an action in a bar  |
| `.danger`           | Coral fill, coral ink                        | The confirming button of a delete dialog |
| `.small` / `.large` | 30 px / 44 px high (default 38 px)           | Dense bars / the hero and bottom bars    |

- Height 38 px, padding 0 16 px, radius 10 px, icon 18 px before the label with 8 px between.
  One line, never wrapped; a button that does not fit drops its icon first, then goes full
  width in its own row.
- Order: the main action is rightmost (bottom-most when stacked), Cancel left of it; a
  reset or destructive ghost sits alone on the far left.
- Loading: the button stays as wide as it was, shows the ring and its "…" label ("Saving …")
  and is `aria-disabled`.

## Icon button (`.icon-btn`)

Square, no border, radius 10 px, hover fill. Three sizes only: 36 px (default), 28 px
(`.small`, in a dense bar, muted) and 44 px round on a dark veil over a picture
(`ViewerRoundButton`). It always has an `aria-label`; the same text as a tooltip is welcome,
never the only name.

## Text field — new (`TextField`)

38 px high (44 px under a coarse pointer), padding 0 12 px, radius 10 px, 1 px
`--gl-field-line` on the surface. A visible label above it (label size, medium) or, for a
search or filter, an icon inside plus an `aria-label`. Placeholder in `--gl-muted`, never the
only label. Focus: the standard ring, the border stays. Error: coral border, alert icon and a
message below. Disabled: opacity 0.45. A clear button (small icon button) appears inside once
it holds text. Renaming in place (a title) is the same field at the title's type size.

## Switch (`Switch`)

Track 38 × 22 px, pill, knob 18 px; off: `--gl-hover` track with a `--gl-field-line` edge; on:
accent track, knob right. The label is left, the switch right in the same row; a row with a
helper line is the "switch row". It applies at once; it never needs Save.

## Radio group (`RadioGroup`)

Full-width rows (padding 10 px 12 px, radius 10 px, min 44 px), optional icon and helper line.
Checked: accent tint, accent edge, a check mark right. One tab stop, the first option while none is
checked; arrows move and select (only move where a choice changes shared data at once: a link's
end date), Home/End jump. For 2–5 options that need a word of explanation each.

## Segmented control (`ChipRow`)

A pill-less track (`--gl-hover`, radius 10 px, padding 4 px) with chips of 30 px height
(44 px target under a coarse pointer), label size, medium. Selected: surface fill, shadow,
semibold. For 2–4 short options of one setting or view; arrows move like a radio group. It is
the only segmented control: view switches, tabs inside a screen and key switches use it.

## Stepper

Minus button, value (mono, min width 56 px, `aria-live="polite"`), plus button; the buttons
are 38 px default buttons. At a limit the button is `disabled`; the limit is visible in the
value. Built only in `music-editor/TrimSection`, which still differs (FOLLOW_UPS, C14).

## Slider (`Slider`)

Track 6 px, pill, `--gl-hover`; filled part accent; thumb 18 px round, surface with a
`--gl-field-line` edge, 44 px target. Its value is shown beside it in mono. It tells its value once let go. Arrow keys step,
Page Up/Down step ten, Home/End jump. Built on `<input type="range">`. The player's position
bar and the excerpt handles are their own instruments and follow the same keys.

## Badge and pill — new (`Badge`)

Caption size, semibold, padding 2 px 8 px, pill radius; one line.

| Tone     | Fill               | Use                                                      |
| -------- | ------------------ | -------------------------------------------------------- |
| neutral  | `--gl-hover`       | A count, "Sample", "Automatic"                           |
| accent   | `--gl-accent-tint` | "Chosen", "Best", the current value in a sheet title     |
| mint     | `--gl-mint-tint`   | "On", "Done", "Saved"                                    |
| lemon    | lemon tint         | A warning count                                          |
| coral    | coral tint         | A failed count                                           |
| on-photo | `--gl-photo-badge` | Number, clip length or mark over a picture (radius 6 px) |

Text is `--gl-ink` on every tone but on-photo.

A badge is not a button. A pill that can be pressed is a small button.

## Tile — new (`Tile`)

A choice shown as a picture or sample: a mood, look, transition or card style. Raised fill,
hairline, radius 10 px, title (body, semibold) and one muted line. Selected: 2 px accent edge
and a check mark top right. Hover: `--gl-hover`. It is a radio in a group (one tab stop,
arrows) or a toggle button, never a link.

## Picture tile (`StripTile`)

4:3, radius 8 px, the picture cropped. Marks sit on a dark veil: number top left, badges
bottom right, date along the bottom. Selecting shows a ring top right on every tile (empty:
white outline; selected: accent with a check) and a 2 px accent edge on the selected ones. A
pending picture is `--gl-hover` with the shimmer; a failed one shows the alert icon and
"Couldn't be read". Marks that appear on hover with a mouse are always shown under a coarse
pointer and on keyboard focus.

## Row (`Row`) — new

A full-width button or link in a list: optional 36 px icon well, label (body, medium), value
or helper line (small, muted), a chevron right when it opens a screen or sheet. Min height
44 px, padding 10 px 12 px, hairline between rows or a card border per row. The whole row is
the target. Loading: the helper line says what runs ("Saving … 34 %"); disabled: opacity 0.45
with the reason as its helper line.

## Menu — new (`Menu`)

Opened by a "More" icon button (`aria-haspopup="menu"`, `aria-expanded`). A surface with
hairline, radius 14 px, shadow, padding 4 px, min width 220 px; items 40 px high (44 px under
a coarse pointer), padding 0 12 px, radius 8 px, icon before the label. A destructive item is
last, after a separator, in `--gl-danger-text`. Up to 720 px a menu with more than four items
opens as a bottom sheet. Arrows move, Home/End jump, Enter or Space runs, Esc or a tap outside
closes and returns the focus to the button. Built on the native `popover`.

## Section head (`SectionHead`) and reset (`ResetButton`)

An uppercase eyebrow (caption size, semibold, muted) with, right of it, the state badge:
neutral "Automatic" or accent "Chosen". "Back to automatic" is a small ghost button with the
reset icon; on Automatic it is `aria-disabled` and says so.

## Progress

| Form                      | Look                                              | Use                                          |
| ------------------------- | ------------------------------------------------- | -------------------------------------------- |
| Ring (`.ring`)            | 16 px (36 px in the blocking overlay), mint head  | Unknown length; always beside its label      |
| Bar — new (`ProgressBar`) | 6 px, pill, mint on `--gl-hover`, fills in 300 ms | Known length, inside a sheet, overlay or row |
| Hairline                  | 2 px along the lower edge of the header or a card | Background work, visible on every screen     |

Mint is progress; lilac (`--gl-searching`) is the subject search and nothing else. A bar has
its text beside it: what runs and how far ("Picture 12 of 48", "34 %"), in mono for the
numbers. `ProgressAnnouncer` speaks it in steps of 10 %.

## Skeleton — new (`Skeleton`)

A `--gl-hover` block of the final size and radius with the shimmer, for content that is on its
way: a tile, a card, a line of text. It reserves the room, so nothing shifts when the content
arrives. Still under reduced motion.
