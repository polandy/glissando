# Interaction

Part of the [design concept](../design-concept.md).

## Touch targets

- Under a coarse pointer every target is at least 44 × 44 px (`--gl-hit-min`). `.btn`,
  `.icon-btn` and the switch keep their look and grow an invisible pad; a control with flush
  neighbours (a row, a field, a chip) takes `min-height: var(--gl-hit-min)` instead.
- Two targets keep 8 px between their visible boxes so the pads never overlap; the nearer
  target wins nothing by accident.
- Destructive targets never sit next to the main action without that gap, and never where the
  main action was a moment ago.
- `src/app/guards/*touch-targets.browser.test.ts` hit-tests every screen, sheet and editor; a
  new screen joins it.

## Pointer, hover, press

- Hover styles apply under `hover: hover` only, so a tap leaves no stuck hover.
- **No hover-only action.** Whatever a mouse reveals on hover is always visible under a coarse
  pointer and on keyboard focus, or has a visible second way (the selection bar, a menu).
- A tooltip (`title`) repeats a name; it never holds the only explanation.
- A tap acts on release, inside the target. A long press is only a shortcut (start dragging)
  for something a visible control also does. No double tap, no swipe-only action.
- A tap on a picture tile selects where selecting is the screen's job (ADR-0039) and opens
  otherwise; one screen, one meaning.

## Keyboard

Everything works without a pointer. The shared keys:

| Key                         | Does                                                                        |
| --------------------------- | --------------------------------------------------------------------------- |
| Tab / Shift+Tab             | Next / previous control, in reading order                                   |
| Enter, Space                | Activate; Space toggles a selection                                         |
| Arrows                      | Move inside one widget: radio group, segmented control, menu, strip, slider |
| Home / End                  | First / last inside that widget                                             |
| Esc                         | Close the top layer, end selecting, cancel an edit in place                 |
| Delete / Backspace          | Remove the selected pictures (with Undo)                                    |
| Shift / Ctrl+click or Space | Extend / add to a selection                                                 |
| Space, ← →, F, Esc          | Player: play or pause, previous or next, full screen, close                 |

- A composite widget (group, menu, strip) is **one** tab stop with a roving focus inside.
- A single-letter shortcut works only inside the player and the strip, never while a text
  field has the focus, and always doubles a visible control.
- Enter in a single-field form runs its main action; Esc leaves it unchanged.

## Focus

- The ring is the one from [Components](COMPONENTS.md), on `:focus-visible`; it is never
  removed and never restyled per component.
- Focus order is reading order: header, content top to bottom, bottom bar. No positive
  `tabindex`.
- Opening a layer moves the focus into it (the first control, or Cancel in a destructive
  dialog); a modal layer keeps it inside; closing returns it to the opener, or to the nearest
  remaining control when the opener is gone (the next tile after a removal).
- A new screen puts the focus on its heading (`tabindex="-1"`), so a screen reader starts at
  the top.
- Content that arrives never takes the focus; it is announced
  ([Accessibility](ACCESSIBILITY.md)).

## No layout shift

- An action never moves the control that started it, nor puts another control under the
  pointer. A label that changes ("Save" → "Saving …") keeps the button's width.
- Room for late content is reserved: a skeleton, a fixed line height for a line that may
  appear, mono tabular figures for running numbers.
- A notice or bar that appears pushes content only below what the user is looking at, or
  overlays (toast, selection bar) with clearance so it covers no control.
- Fonts load with `font-display: swap`; a picture has its aspect ratio before it loads.

## Undo and confirm

One rule: **undo when the step can be taken back, confirm when it cannot; never both.**

| Step                                                                                 | Answer                                                                         |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| Remove pictures, a song, a caption, a chapter; reset; reorder; shuffle               | Applies at once; toast with "Undo"                                             |
| Delete a slideshow stored on this device                                             | Applies at once; toast "Slideshow deleted" with "Undo", from every entry point |
| Delete something others see or that cannot be restored (on the server, a share link) | Confirm dialog naming the object and consequence                               |
| Leave with an unsaved selection or typed input                                       | Confirm dialog: "Discard" / "Keep editing"                                     |
| Overwrite or replace a stored thing                                                  | Confirm dialog                                                                 |
| Settings, switches, choices in a sheet                                               | Apply at once, no toast; the control is the undo                               |

- Undo restores everything: place, settings and selection. It stays available as long as its
  toast ([Patterns](PATTERNS.md) § Toast); after that the step is final and stored data may be freed.
- A menu item or button that opens a dialog or sheet before anything happens ends in "…"
  ("Delete slideshow …"); one that acts at once does not.
- A confirm dialog names its object and its buttons say the outcome
  ([Patterns](PATTERNS.md) § Dialog).

## Disabled

- Prefer hiding what can never apply here and enabling what can; disable only what applies
  in principle but not right now.
- `aria-disabled="true"` (focusable, announced) when the user cannot see why: the reason is a
  visible helper line or is said when the control is activated. The `disabled` attribute only
  when the reason is plain on screen (a stepper at its limit, a form's main button while a
  required field beside it is empty).
- The main action of a screen with a required choice is never silently dead: pressed while incomplete, it says
  what is missing.

## Feedback for actions that take time

| Takes        | Feedback                                                                              |
| ------------ | ------------------------------------------------------------------------------------- |
| Under 100 ms | The result itself                                                                     |
| Up to 1 s    | The pressed state; no spinner (a flash of one is noise)                               |
| 1–10 s       | The control's loading state or the ring with a label                                  |
| Over 10 s    | A bar with what runs and how far, a Cancel; in the background where the app can go on |
| Done         | A toast, or a mint notice when the result must stay readable ("Saved to Downloads.")  |

- A running job survives leaving the screen and reports in the header on every screen.
- Cancel stops within a second and says what was kept ("Opening cancelled, nothing saved.").
- A second start of the same job is not offered while it runs; its control says so
  ("Once the running save is done").
- Progress never runs backwards and never sits at 100 % while work continues.

## Navigation

- Every screen is one history entry; the back arrow, the browser's back and the phone's back
  gesture do the same ([app/NAVIGATION.md](../app/NAVIGATION.md)).
- Sheets, dialogs, menus and the viewer push no entry: back closes the open layer first. Settings and its
  Links step are entries of their own instead, so back leads from the step to Settings.
- At most four levels deep. Where the user is shows in the breadcrumb.
