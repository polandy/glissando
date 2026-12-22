# Embed library

The player as a library a host page mounts in its own origin. The decision, the contract, the
sizes and the host's CSP are in [ADR-0066](adr/0066-embed-library.md). This page maps each seam
that ADR lists to the code that provides it; a seam without a row is not built.

| Seam | What the embed needs                                                                               | Where                                                                                                      | Described in                                       |
| ---- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| 1    | The caller passes the decode worker's factory                                                      | `createPagePlayer`, `src/export-player/page-player.ts`                                                     | [html_export/CODE.md](html_export/CODE.md)         |
| 2    | The view builds into a container                                                                   | `createPageView`, `src/export-player/page-view.ts`                                                         | [html_export/CODE.md](html_export/CODE.md)         |
| 4    | Picture events: the page is told the slide the player has reached (the close control is not built) | `slideIndexAt`, `src/export-player/page-timeline.ts`; the `slide` hook, `src/export-player/page-player.ts` | [html_export/CODE.md](html_export/CODE.md)         |
| 5    | A picture load carries an `AbortSignal`                                                            | `OpenPicture`, `src/player/browser/picture-loader.ts`                                                      | [player/PLAYER_API.md](player/PLAYER_API.md)       |
| 7    | A shown slideshow takes new motion for the slides that have not begun                              | `updateUpcoming`, `src/player/slideshow-player.ts` and `src/export-player/page-player.ts`                  | [player/PLAYER_API.md](player/PLAYER_API.md)       |
| 8    | The focus worker is told its file URLs                                                             | `embedFocusAssets`, `src/focus/embed-focus-assets.ts`                                                      | [library/FOCUS_SEARCH.md](library/FOCUS_SEARCH.md) |
| 9    | Each model loads when it is first needed                                                           | `src/focus/embed-focus-models.ts`                                                                          | [library/FOCUS_SEARCH.md](library/FOCUS_SEARCH.md) |
| 10   | The focus worker downsizes the picture it is given                                                 | `detectionPixels`, `src/focus/answer-embed-focus.ts`                                                       | [library/FOCUS_SEARCH.md](library/FOCUS_SEARCH.md) |

`node scripts/measure-embed.mjs` prints what the library would ship, by part and kind.
