# Waiting and errors

- **Blocking overlay** (`BlockingOverlay`): a title and one line, always; e.g. "Creating
  slideshow …". With a progress it shows a bar instead of the spinner, optionally a note (the
  file name) and "Cancel".
- **Notice** (`Notice`): inline at the cause; lemon for warnings, coral for errors, mint for
  progress (the pictures of a new slideshow still coming in, with a meter). An import that ended with its
  tab is told of at the next start by a lemon notice on the slideshow's screen
  ([ADDING_PICTURES.md](slideshow-editing/ADDING_PICTURES.md), Pictures that did not make it in). Links in its
  text, optionally buttons below it and a ✕ that dismisses it.
- **Toast** (`Toast` + `toast/toaster.ts`): one at a time, bottom (right from 700 px viewport width); an optional
  action and a close button. A toast without an action is gone after 6 s; one with an action stays until the
  action is used, it is dismissed, another replaces it or its screen is left. It rises above a bottom bar
  (the import wizard's actions, the slideshow's selection bar, the start screen's status line) as far as
  that bar is in view.
  A toast about one screen (`route`) ends once the app leaves that screen; one saying why the app
  moved, such as "Slideshow deleted", stays.
  The hidden frame card's "Undo" is tied to the start screen, a failed server create's "Try again" to the
  wizard's music step.
- **Dialog** (`Dialog`): a native modal dialog, only when the user must decide.
- **Export failures**: a video or web page that cannot be created shows a mapped sentence with a way out
  (`export-errors/describe-export-failure.ts`), never the error's own message; that goes to the console
  and a "Show details" fold (`scripts/no-raw-error-text.sh` guards it).
- **Route skeleton** (`routes/RouteSkeleton.svelte`): stands where loading content will be. The start
  screen's cards are as wide as the loaded ones, and as tall as a card with facts and a date on one
  line each; up to 360 px wide, card and skeleton reserve two lines for each.
