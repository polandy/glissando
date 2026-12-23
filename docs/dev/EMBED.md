# Embed library

The player as a library a host page mounts in its own origin. The decision, the contract, the
sizes and the host's CSP are in [ADR-0066](adr/0066-embed-library.md). This page maps each seam
that ADR lists to the code that provides it; a seam without a row is not built.

| Seam | What the embed needs                                                                               | Where                                                                                                                                                                                                      | Described in                                       |
| ---- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| 1    | The caller passes the decode worker's factory                                                      | `createPagePlayer`, `src/export-player/page-player.ts`                                                                                                                                                     | [html_export/CODE.md](html_export/CODE.md)         |
| 2    | The view builds into a container                                                                   | `createPageView`, `src/export-player/page-view.ts`                                                                                                                                                         | [html_export/CODE.md](html_export/CODE.md)         |
| 3    | Every rule and token of the player page hangs under one root class                                 | `embedStyles`, `build/embed-styles.ts`                                                                                                                                                                     | [The stylesheet](#the-stylesheet)                  |
| 4    | Picture events: the page is told the slide the player has reached (the close control is not built) | `slideIndexAt`, `src/export-player/page-timeline.ts`; the `slide` hook, `src/export-player/page-player.ts`                                                                                                 | [html_export/CODE.md](html_export/CODE.md)         |
| 5    | A picture load carries an `AbortSignal`                                                            | `OpenPicture`, `src/player/browser/picture-loader.ts`                                                                                                                                                      | [player/PLAYER_API.md](player/PLAYER_API.md)       |
| 6    | The caption font loads from a file the host serves, and can be taken out again                     | `loadCaptionFontFile`, `src/export-player/caption-font-file.ts`                                                                                                                                            | [The caption font](#the-caption-font)              |
| 7    | A shown slideshow takes new motion for the slides that have not begun                              | `updateUpcoming`, `src/player/slideshow-player.ts` and `src/export-player/page-player.ts`                                                                                                                  | [player/PLAYER_API.md](player/PLAYER_API.md)       |
| 8    | The focus worker is told its file URLs                                                             | `embedFocusAssets`, `src/focus/embed-focus-assets.ts`                                                                                                                                                      | [library/FOCUS_SEARCH.md](library/FOCUS_SEARCH.md) |
| 9    | Each model loads when it is first needed                                                           | `src/focus/embed-focus-models.ts`                                                                                                                                                                          | [library/FOCUS_SEARCH.md](library/FOCUS_SEARCH.md) |
| 10   | The focus worker downsizes the picture it is given                                                 | `detectionPixels`, `src/focus/answer-embed-focus.ts`                                                                                                                                                       | [library/FOCUS_SEARCH.md](library/FOCUS_SEARCH.md) |
| 11   | The player acts only inside its own container, whose root takes the focus a hidden button loses    | `placeCaptions`, `src/export-player/page-player.ts`; `src/export-player/on-size-change.ts`; `view.root` and `holdsFocus`, `src/export-player/page-view.ts`; `toggleFullscreen`, `src/ui-kit/fullscreen.ts` | [html_export/CODE.md](html_export/CODE.md)         |

The facade passes `holdsFocus`, focuses the Play button at mount, and on close ends full screen if
its root has it and gives the focus back to the host.

`node scripts/measure-embed.mjs` prints what the library would ship, by part and kind.

## The stylesheet

`embedStyles(pageCss, tokensCss, rootClass)` turns the exported page's `page.css` and the design
tokens into the embed's stylesheet. The caller passes the root class; the host's container carries
it and is also the view's `stateRoot`. The exported page keeps `page.css` as it is.

| In `page.css`                           | In the embed's stylesheet                                                  |
| --------------------------------------- | -------------------------------------------------------------------------- |
| the page's tokens on `:root`            | on `.<root>`                                                               |
| `html, body`                            | `.<root>`, without `height`, with `position: relative` and `outline: none` |
| `noscript p`                            | left out                                                                   |
| `[data-controls="hidden"] .controls`    | `.<root>[data-controls="hidden"] .controls`                                |
| `[data-controls="hidden"] body`         | `.<root>[data-controls="hidden"]`                                          |
| any other selector, each part of a list | `.<root> ` in front                                                        |
| `position: fixed`                       | `position: absolute`                                                       |
| `@media`                                | kept, its rules rewritten the same way                                     |

The root draws no focus ring because it only holds the focus for its buttons, which keep theirs.

Anything else that names the page (`html`, `body`, `:root`), another at-rule, a nested rule or a
`position: fixed` it cannot rewrite fails with an error that names the rule.

What the stylesheet leaves to the host:

- The container's place and size. The root class is `position: relative`, so an overlay is
  positioned by an element around the container. The start card needs about 300 px of height; in
  a lower container its play button is cut off.
- The title's size follows the viewport's width (`6vw`, 28 to 52 px), not the container's.
- The host's own rules for bare class names such as `.card` also reach the view's elements.

## The caption font

`loadCaptionFontFile(url, fonts)` loads the font file at `url`, adds it to `fonts` (the document's
own by default) under the caption font's family name and weight range, and resolves with a function
that takes it out again. A host page needs `font-src 'self'` and no `data:` URL for it. Captions are
drawn into the picture, so the font has to be loaded before the first frame. A file that does not
load rejects with the browser's error and adds nothing.

The exported page and the share page keep their `@font-face` with a `data:` URL. The fonts of title
and chapter cards are not covered.
