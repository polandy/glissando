# Patterns

Part of the [design concept](../design-concept.md). Containers and feedback; the controls
inside them are in [Components](COMPONENTS.md).

## Header (`Header`)

A 56 px sticky bar on every screen. Start: logo mark and wordmark. Elsewhere: back arrow, then
the breadcrumb (earlier crumbs are links and hidden up to 720 px, the current one is ink,
semibold and ellipsised). Right: background-work indicators, then the screen's own buttons —
at most two visible, the rest in a "More" menu. The library's "New slideshow" reads "New" up to
720 px and keeps its full accessible name. Background work shows as a ring with a label
(the label hidden up to 720 px, the ring and its accessible name stay) and a 2 px hairline
along the lower edge. Start's wordmark gives way to the rings: below 360 px while two show,
up to 720 px while three or more show. It is hidden visually only (the logo mark stays), so
rings and buttons never overlap. The words are the same at
every width.

## Card (`.card`)

Surface, hairline, radius 14 px, padding 16 px. A card that opens something is one button:
the whole card is the target, with its own "More" button as a second, separate target.

| State    | Look                                                                 |
| -------- | -------------------------------------------------------------------- |
| Hover    | The hairline turns `--gl-field-line`; no lift, no scale              |
| Focus    | The standard ring around the card                                    |
| Loading  | A skeleton of the cover and two lines                                |
| Busy     | Its meta line names the work, with a 2 px hairline on the lower edge |
| Disabled | Opacity 0.45, the reason as its meta line ("Not on this device")     |
| New      | A dashed hairline, plus icon and label ("New slideshow"), no fill    |

## Sheet (`Sheet`)

For a choice or a task that keeps the screen in view. Up to 720 px a bottom sheet (radius
14 px on top, max 85 % high, scrolls inside); from there centred (520 px) or a side panel
(440 px). One header for every sheet:

- Title left in the display font (panel-title size), optionally the current value as an accent
  badge beside it and one muted meta line below.
- A close button (✕, "Close") top right, always. Inside a flow a back arrow replaces the
  title's left edge ("Back").
- The header stays in view (sticky, surface colour) over a step whose list can grow long
  (Settings → Links).
- Body with 20 px padding and 16 px between groups.
- Footer, optional and sticky: the main action right ("Done", "Save video"), a reset or
  destructive ghost left. A sheet whose controls apply at once has "Done" as its only footer
  button.

Esc, the close button and a tap on the backdrop close it; the focus returns to the opener.
A sheet with unsaved typed input asks before it closes on the backdrop. A sheet never opens a
second sheet on top: a step replaces the content and offers Back.

## Dialog (`Dialog`)

Only when the user must decide before anything else can happen. Max 400 px, padding 20 px,
radius 14 px. Title (title size, semibold) says the question with its object ("Delete “Summer
in the hills”?"), one or two sentences say the consequence, buttons right-aligned: Cancel
(ghost) then the action named by its outcome ("Delete", "Discard"), `.danger` when it destroys,
otherwise `.primary`. Never "OK" / "Yes" / "No". The focus starts on Cancel for a destructive
dialog, on the action otherwise. Esc is Cancel; the backdrop does not close it. A dialog that waits
for its request stays open with the action in its loading form ("Turning off …", same width);
until the answer, Cancel and Esc do nothing, as the request can't be taken back.

## Notice (`Notice`)

A message that stays, inline at its cause, above the content it concerns.

| Tone  | Look                              | Use                                                                    | Role                  |
| ----- | --------------------------------- | ---------------------------------------------------------------------- | --------------------- |
| warn  | Lemon tint and edge, warning icon | Something will not be as expected ("12 pictures did not make it in …") | `status`              |
| error | Coral tint and edge, alert icon   | Something failed and needs the user                                    | `alert`               |
| mint  | Mint tint and edge, check icon    | A lasting confirmation ("Saved to …")                                  | `status`              |
| mint  | Mint tint and edge, info icon     | Advice before a long step starts ("Keep Glissando in front …")         | none (`live={false}`) |
| mint  | Mint tint and edge, info icon     | Work that goes on, with its meter ("Bringing in your …")               | none (`live={false}`) |
| mint  | Mint tint and edge, info icon     | An offer the user can leave ("2 pictures set aside …")                 | none (`live={false}`) |

Padding 12 px, radius 10 px, text in ink. It says what happened and what to do, with the way
out as buttons below the text (small, the first one default, others ghost) and a ✕ when it
may be dismissed. It reserves no room before it appears, but appears above the fold of what
the user just did, never above a control under the finger.

## News card (`WhatsNewCard`)

What an update brought, once, above the library: surface, radius 14 px, `--gl-shadow`, an accent-tint
icon well, a title with one muted meta line, up to three points in columns (one column up to
720 px). "Got it" is a default button, "See all" a ghost; never an accent button. It covers nothing,
never takes the focus, and glides shut ([WHATSNEW_SCREEN.md](../app/WHATSNEW_SCREEN.md)).

## Toast (`Toast`)

The answer to an action, on the inverse surface, radius 14 px, bottom (bottom right from
720 px), above any bottom bar. One at a time; a new one replaces the shown one.

| Kind        | Stays                                                 | Has                                 |
| ----------- | ----------------------------------------------------- | ----------------------------------- |
| Plain       | 6 s                                                   | ✕                                   |
| With action | Until used, dismissed, replaced or its screen is left | One ghost action ("Undo"), ✕        |
| Error       | Until dismissed                                       | Coral mark, optional "Try again", ✕ |

One line where it fits, two at most. It never carries the only copy of something the user
must read; that is a notice. `role="status"`, an error `role="alert"`.

## Blocking overlay (`BlockingOverlay`)

Only for work that must finish before the app can go on (creating, opening a file). A centred
box (max 380 px) on the backdrop: a title ("Opening slideshow …"), one line of what happens
now, the large ring or, with a known length, a bar, optionally a note (the file name) and
"Cancel". Work that can run behind the app does so and reports in the header instead.

## Bottom bars

- **Action bar**: surface with a hairline above, Cancel/Back as ghost left, the main
  action large and right, full width up to 720 px.
- **Selection bar**: the inverse surface, floating 8 px from the edges, radius 14 px. A count
  badge and "3 selected", "Done" as its primary button, then the actions as labelled icon
  buttons (icon over a label), the destructive one last in `--gl-inverse-danger`. An action
  that cannot apply is `aria-disabled` with its reason. Esc ends selecting.
- **Status bar** (start): small, muted, a dot (mint: all stored; lemon: needs attention) and
  one line; an action as a small button right.

## Empty

An empty container explains itself and offers the way out, in the place the content will
take: an icon (26 px, muted), a title (title size) saying what will be here, one muted line,
and the one action that fills it — the primary button when the whole screen is empty, a
default button inside a section. Dashed hairline when it is also a drop target. Never a bare
"No items". One exception has no action: the list of links in Settings, because a link is made from a
slideshow's Share.

## Loading

1. Under 300 ms: nothing.
2. Content on its way: a skeleton of its final size; no spinner in the middle of a screen.
3. An action that takes over 1 s: the control shows its loading state with the "…" label.
4. Known length: a bar with "what · how far"; over 10 s it offers Cancel or runs in the
   background.

## Error

| Where it happened          | Shown as                                                                      |
| -------------------------- | ----------------------------------------------------------------------------- |
| A field                    | Coral edge, icon and a line below; announced on blur or submit                |
| An action the user started | An error toast with "Try again", or a notice when it must be read             |
| Loading a screen's content | An error notice in the content's place with "Try again"                       |
| Background work            | The indicator ends; a notice where the result would have shown                |
| Unexpected                 | The "Something went wrong" notice with "Reload app" and a "Show details" fold |

An error says what happened and what to do next, in the user's words; the raw error text goes
to the console and the "Show details" fold (`scripts/no-raw-error-text.sh`). Input and
selection survive an error.

## Drag and drop

A drop target shows a dashed accent edge and a line ("Drop pictures for a new slideshow, or a Glissando file to open it") while a
file is over it. A dragged tile leaves a `--gl-hover` gap and travels as a ghost with the
shadow; the others glide aside in 300 ms. Every drag has a second way: a file button, "Move"
in the selection bar, arrow keys ([Interaction](INTERACTION.md)).
