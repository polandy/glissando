# Title slide and closing slide

Mockup: https://polandy.github.io/glissando-assets/mockups/title-slides/. Player look and timing:
[player/TITLE_CARDS.md](../../player/TITLE_CARDS.md). ADR-0032.

## Stored

`StoredSlideshow.openingCard` and `closingCard` are optional. Each card is:

| Field        | Value                                                                            |
| ------------ | -------------------------------------------------------------------------------- |
| `title`      | text by the caption rule; empty means the slide is not shown                     |
| `subtitle`   | text by the caption rule, may be empty                                           |
| `style`      | `modern` · `quiet` · `bold` · `classic`                                          |
| `position`   | `centre` · `bottom-left`                                                         |
| `entrance`   | `rise` · `words` · `letters` · `focus` · `slow-fade`                             |
| `background` | `{ kind: "colour", colour }` or `{ kind: "picture", pictureId, fade, tint }`     |
| `motion`     | boolean. Opening: reveal. Closing: fade in. Only applies on a picture background |

- `colour` is a swatch id or a `#RRGGBB` taken from a picture's colours. The hex is kept as it
  was picked: it does not follow later changes to the pictures.
- `fade` is a whole number from 0 to 100, in steps of 5. The veil amount is `fade / 100`.
- `tint` is `picture`, `light` or `dark`: the veil's tint, as the composer reads it
  ([TITLE_CARD_COMPOSITION](../../player/TITLE_CARD_COMPOSITION.md)).
- The swatches are `plum` `#2A2340`, `night` `#14111C`, `cream` `#FFF3E2`, `peach`
  `#FFB59A`, `mint` `#8FD9C4` and `lemon` `#FFD95A` (BRAND.md, card palette).
- Every stored picture has `colours: { veil, accent }`, worked out when it is added
  ([TITLE_CARD_COLOURS](../../player/TITLE_CARD_COLOURS.md), ADR-0033).
- When a card's picture is removed from the slideshow, its background moves to the first
  picture (opening) or the last picture (closing), keeping its fade and tint. If no picture is
  left, it becomes `plum`.
- Both cards and the picture colours go into the `.glissando` file (version 13) and the server
  document, in the same way as `portraitPictures`.

## In the editor

- The picture strip has a **Title slide** tile before the first picture and a **Closing
  slide** tile after the last one. The tiles do not move with dragging or selecting.
- A card that is absent or has an empty title shows a dashed tile with "+" and its label.
  Otherwise the tile shows a small still of the card, taken at the end of its enter phase.
- Tapping a tile opens the card sheet: a bottom sheet on the phone, a dialog from 720 px.
  Opening an absent card shows a draft with defaults; nothing is stored until "Add title slide" / "Add closing slide":
  - **Title slide:** the title is the slideshow's title; the subtitle is empty while that title
    is still the automatic month title or already the capture day range (it would only
    repeat it), otherwise the capture day range (also for a numbered title such as "July 2025 · 2"). Style `modern`, `centre`, entrance `rise`. The background is the first picture at
    fade 60, tint `picture`, with reveal on.
  - **Closing slide:** an empty title (placeholder "Thank you for watching"), an empty
    subtitle, style `modern`, `centre`, entrance `rise`. The background is the last picture at
    fade 60, tint `picture`, with fade in on.
- The sheet, top to bottom:
  - A 16:9 **preview**, sticky at the top of the sheet. It is drawn by the DOM renderer's card
    code, with a **Play** button that runs the slide's timing once. Its enter phase plays when
    the sheet opens.
  - **Title** and **Subtitle** fields with counters out of 80.
  - **Style**: four cards, each with "Aa" set in that style.
  - **Entrance**: a wrapping row of chips: Rise · Word by word · Letter by letter · Focus · Slow
    fade.
  - **Background**: Colour | Picture. Colour shows two swatches from a picture, a hairline, then
    the six fixed swatches. The two are the `veil` and `accent` colours of the first picture
    (title slide) or the last picture (closing slide) in the show's order; with no picture,
    only the six show. Picture shows the slideshow's pictures, the **Fade** slider (Subtle …
    Strong), the **Tint** chips (From picture · Light · Dark), and the **Reveal** toggle (title
    slide) or the **Fade in** toggle (closing slide).
  - **Position**: Centre | Bottom left.
  - Style, Colour | Picture, the pictures and Position are radio groups: one tab stop on the chosen
    option, the arrow keys, Home and End choose and focus another (selection follows focus).
  - A one-line **hint** on the timing ("About 4 s, on the beat. With Reveal, the picture takes
    over.").
  - **Remove** (title slide / closing slide), only for a stored card. This deletes the card, and its tile turns dashed.
  - The primary button reads "Done" for a stored card and "Add title slide" / "Add closing slide" for a draft.
- **A change updates the preview in place.** It shows the settled state at once (the text
  shown, the veil at its amount): no replay, no fade from black, and the sheet keeps its
  scroll position. Only Play, opening the sheet and picking an entrance run the timing; picking
  an entrance plays its enter phase once.
- Every change to a stored card is saved as it is made, like the other sheets. A draft is stored
  only by "Add …"; Close / Escape / the backdrop closes the sheet and discards it.
