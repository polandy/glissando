# Copy and tone

Part of the [design concept](../design-concept.md). The words themselves — one per concept, in
English and German, with the banned variants — are the glossary [COPY.md](../COPY.md);
`src/app/i18n/catalogue-glossary.test.ts` enforces it. This section is how sentences are built
from them.

## Voice

A calm, capable helper standing next to the user: plain, short, concrete. Not a machine
reporting on itself, not a mascot.

| Do                                    | Don't                                           |
| ------------------------------------- | ----------------------------------------------- |
| "Saved to Downloads."                 | "Export completed successfully!"                |
| "Couldn't read 3 pictures. Try again" | "Error: decode failed (code 4)"                 |
| "Your pictures stay where they are."  | "Originals are not modified by this operation." |
| "Crossfade to picture 4, 0.6 s."      | "The engine interpolates over 600 ms."          |
| "Add music"                           | "Click here to add a soundtrack"                |

- Speak to the user as "you" (German "du", never "Sie"); the app is "Glissando", never "we" or
  "I". No exclamation marks, no "please" except the update ask, no "sorry", no "oops".
- Say what the user sees and can do; never how the app works it out, never an internal name,
  code or file path. The raw error stays behind "Show details".
- Short first: a label is one to three words, a helper line one sentence, a dialog two.
- The same thing has the same words at every width, on every screen, in the toast, the dialog
  and the user guide. A narrow layout may drop words ("Add pictures" → "Add"), never change
  them.

## Building blocks

| Element                | Form                                                                                |
| ---------------------- | ----------------------------------------------------------------------------------- |
| Button, menu item      | The outcome as verb, or verb + object: "Save", "Add pictures", "Back to automatic"  |
| Screen and sheet title | A noun ("Music", "Share") or the question of a step ("Which pictures?")             |
| Dialog title           | The question with its object: "Delete “Summer in the hills”?"                       |
| Dialog buttons         | Cancel + the outcome ("Delete", "Discard"); never OK / Yes / No                     |
| Field label            | A noun, no colon; the placeholder is an example, never the label                    |
| Helper line            | One sentence saying what the viewer will see                                        |
| Value                  | The thing itself: "3 songs", "Calm", "Automatic"; never "Yes" / "Enabled"           |
| Progress               | What runs, then how far: "Saving … 34 %", "Picture 12 of 48"                        |
| Toast                  | What happened, past tense: "Slideshow deleted", "3 pictures removed"                |
| Error                  | What happened + what to do: "Not enough storage. Remove a slideshow and try again." |
| Empty state            | What will be here + the action that fills it                                        |

## Typography of strings

- **Sentence case** everywhere: buttons, titles, labels, menu items. Capitals only for the
  first word, names (Glissando, Immich), and a quoted label of another platform ("Add to
  Dock"). Uppercase only by CSS, in the eyebrow.
- **Full stop**: a full sentence in a helper line, notice or dialog body ends with one. A
  button, label, title, value and a toast of a single phrase do not. Two sentences always do.
- **Ellipsis**: the one character "…" with a no-break space before it, in both languages. It
  means "this is running" ("Saving …") or "this asks before it acts" ("Delete slideshow …").
  Never three dots, never to trail off.
- **Numbers and units**: a no-break space between number and unit or percent sign ("34 %",
  "184 MB", "0.6 s"); times as "1:38"; ranges with an en dash ("3–5 of 30"). An approximate
  value takes "ca." ("ca. 1:38"), never "about" or "~".
- **Counts** are plural-aware catalogue entries ("1 picture", "3 pictures"), never "picture(s)".
- **Quotes** are curly: “title” around a name the user typed; the apostrophe is "’". Straight
  quotes only in code.
- **Separator**: " · " between two facts in a line, through `Separated` / `Separator`; never
  a dash, slash or pipe. At most three facts in a line.
- **Dates and times** come from `Intl` in the app's language, never hand-built: "2 Nov", the
  year only when it is not the current one; a numeric date only where the pictures' own dates
  are compared in a grid.
- **Contractions** are fine and preferred ("Couldn't", "Won't").

## Languages

- English and German ship together: a new string lands in both catalogues in the same change,
  and no string is built by joining fragments (word order differs).
- German runs about 30 % longer: a button fits its German label at 390 px without wrapping,
  or the layout is wrong, not the translation.
- German keeps the loan words the glossary lists (Clip, Song) and compounds with a hyphen
  (Glissando-Server).
- A string's catalogue key says what it is for, in the current words; a key is renamed when
  its concept is.
