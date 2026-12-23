# Embed library

The player as a library a host page mounts in its own origin. The decision, the contract, the
sizes and the host's CSP are in [ADR-0066](adr/0066-embed-library.md). This page maps each seam
that ADR lists to the code that provides it; a seam without a row is not built.

| Seam | What the embed needs                                                                                       | Where                                                                                                                                                                                                                         | Described in                                       |
| ---- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| 1    | The caller passes the decode worker's factory                                                              | `createPagePlayer`, `src/export-player/page-player.ts`                                                                                                                                                                        | [html_export/CODE.md](html_export/CODE.md)         |
| 2    | The view builds into a container                                                                           | `createPageView`, `src/export-player/page-view.ts`                                                                                                                                                                            | [html_export/CODE.md](html_export/CODE.md)         |
| 3    | Every rule and token of the player page hangs under one root class                                         | `embedStyles`, `build/embed-styles.ts`                                                                                                                                                                                        | [The stylesheet](#the-stylesheet)                  |
| 4    | Picture and close events: the page is told the slide the player has reached, and that the viewer closed it | `slideIndexAt`, `src/player/slide-boundaries.ts`; the `slide` and `close` hooks, `src/export-player/page-player.ts`; `closeLabel`, `src/export-player/page-view.ts`                                                           | [html_export/CODE.md](html_export/CODE.md)         |
| 5    | A picture load carries an `AbortSignal`                                                                    | `OpenPicture`, `src/player/browser/picture-loader.ts`                                                                                                                                                                         | [player/PLAYER_API.md](player/PLAYER_API.md)       |
| 6    | The fonts load from files the host serves, and can be taken out again                                      | `loadFontFile`, `src/export-player/font-file.ts`; `EMBED_FONT_FILES`, `src/export-player/embed-fonts.ts`; `embedFontPackage`, `build/embed-font-package.ts`                                                                   | [The fonts](#the-fonts)                            |
| 7    | A shown slideshow takes new motion for the slides that have not begun                                      | `updateUpcoming`, `src/player/slideshow-player.ts` and `src/export-player/page-player.ts`                                                                                                                                     | [player/PLAYER_API.md](player/PLAYER_API.md)       |
| 8    | The focus worker is told its file URLs                                                                     | `embedFocusAssets`, `src/focus/embed-focus-assets.ts`                                                                                                                                                                         | [library/FOCUS_SEARCH.md](library/FOCUS_SEARCH.md) |
| 9    | Each model loads when it is first needed                                                                   | `src/focus/embed-focus-models.ts`                                                                                                                                                                                             | [library/FOCUS_SEARCH.md](library/FOCUS_SEARCH.md) |
| 10   | The focus worker downsizes the picture it is given                                                         | `detectionPixels`, `src/focus/answer-embed-focus.ts`                                                                                                                                                                          | [library/FOCUS_SEARCH.md](library/FOCUS_SEARCH.md) |
| 11   | The player acts only inside its own container, whose root takes the focus a hidden button loses            | `placeCaptions`, `src/export-player/page-player.ts`; `src/export-player/on-size-change.ts`; `view.root` and `holdsFocus`, `src/export-player/page-view.ts`; `toggleFullscreen` and `isFullscreen`, `src/ui-kit/fullscreen.ts` | [html_export/CODE.md](html_export/CODE.md)         |

The facade passes `holdsFocus` and `closeLabel`, focuses the Play button at mount, and on close ends
full screen if its root has it (the player does so itself for a click on its close button) and gives
the focus back to the host.

`isFullscreen` (`src/ui-kit/fullscreen.ts`) asks the root node of the element, so full screen is
left as well when the container sits inside a shadow tree; `document.fullscreenElement` names the
shadow host there.

The package carries Instrument Sans and Bricolage Grotesque with OFL files; a new card style starts in `EMBED_CARD_STYLES`.

`node scripts/measure-embed.mjs` prints what the library would ship, by part and kind.

## The stylesheet

`embedStyles(pageCss, tokensCss, rootClass)` turns the exported page's `page.css` and the design
tokens into the embed's stylesheet. The caller passes the root class; the host's container carries
it and is also the view's `stateRoot`. The exported page keeps `page.css` as it is.

| In `page.css`                                                          | In the embed's stylesheet                                                  |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| the page's tokens on `:root`                                           | on `.<root>`                                                               |
| `html, body`                                                           | `.<root>`, without `height`, with `position: relative` and `outline: none` |
| `noscript p`                                                           | left out                                                                   |
| `[data-state="…"]`, `[data-controls="…"]` or both, before a descendant | the same on `.<root>`, e.g. `.<root>[data-controls="hidden"] .controls`    |
| `[data-controls="hidden"] body`                                        | `.<root>[data-controls="hidden"]`                                          |
| any other selector, each part of a list                                | `.<root> ` in front                                                        |
| `position: fixed`                                                      | `position: absolute`                                                       |
| `@media`                                                               | kept, its rules rewritten the same way                                     |

The root draws no focus ring: it only holds the focus for its buttons, which keep theirs.

Anything else that names the page (`html`, `body`, `:root`), another at-rule, a nested rule or a
`position: fixed` it cannot rewrite fails with an error that names the rule. So does `data-state`
or `data-controls` in any other shape (`>`, `+` or `~` after it, `:hover` or a class on it, no
value, an unquoted value, inside `:not(…)`): these attributes sit on the root itself, so a
guessed scope would never match. A selector list is split only at a comma outside brackets and
strings.

A closable card's title clears the close button and safe areas in any container.

What the stylesheet leaves to the host:

- The container's place and size. The root class is `position: relative`, so an element around
  it positions overlays. A start card under about 300 px high cuts off its play button.
- The title's size follows the viewport's width (`6vw`, 28 to 52 px), not the container's.
- The host's own rules for bare class names such as `.card` also reach the view's elements.

## The fonts

`EMBED_FONT_FILES` lists every font file the package carries: the caption font, then what the card
styles in `EMBED_CARD_STYLES` need. `embedFontPackage()` derives the package's files from it, each
font with its licence, all at the package's root. A font without an entry in `COMMITTED_LICENSES`
fails.

`embedFontFilesFor(slideshow)` names the files one slideshow needs: the caption font, and the title
card's when it has one. It refuses a card whose font is not shipped.
`embedFontUrl(file, assetBaseUrl)` is the file's address at the host. Like
`embedFocusAssets` it builds it with `embedAssetUrl` (`src/embed/asset-url.ts`), which refuses an
`assetBaseUrl` that is not absolute or does not end in `/`.

`loadFontFile(file, url, fonts)` loads the font file at `url`, adds it to `fonts` (the document's
own by default) under the file's family name, weight and style, and resolves with a function that
takes it out again. A host page needs `font-src 'self'` and no `data:` URL for it. Captions and
cards are drawn into the picture, so their fonts have to be loaded before the first frame. A file
that does not load rejects with the browser's error and adds nothing.

The exported page and the share page keep their `@font-face` with a `data:` URL.
