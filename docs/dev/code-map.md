# Code map

## Where code goes

Put a change in the folder whose row describes it (checked by `scripts/code-map.sh`).

| Path                   | Holds                                                           |
| ---------------------- | --------------------------------------------------------------- |
| `src/app/`             | the Svelte UI: screens, components, settings and their wiring   |
| `src/beats/`           | beat and tempo detection in music                               |
| `src/compose/`         | turning pictures and music into a slideshow's slides and timing |
| `src/culling/`         | finding blurred and near-duplicate pictures                     |
| `src/dom-exception/`   | telling `DOMException`s apart                                   |
| `src/embed/`           | what the embed library's parts share                            |
| `src/export-player/`   | the player that runs inside an exported HTML page               |
| `src/file-page/`       | the page that opens a folder of `.glissando` files              |
| `src/focus/`           | finding the faces and objects a picture is framed on            |
| `src/frame/`           | the picture-frame mode: deck, rounds and tap controls           |
| `src/glissando-file/`  | writing, reading and checking the `.glissando` file             |
| `src/html-export/`     | building the exported HTML page                                 |
| `src/immich/`          | the Immich client and photo browsing                            |
| `src/import/`          | reading pictures, videos and music into the app                 |
| `src/library/`         | stored slideshows and their media in IndexedDB                  |
| `src/loudness/`        | measuring and levelling a song's loudness                       |
| `src/music-analysis/`  | running beat and loudness analysis in a worker                  |
| `src/places/`          | naming the place a picture was taken                            |
| `src/player/`          | the framework-free WebGL2 player engine                         |
| `src/pwa/`             | installing the app and updating its service worker              |
| `src/qr-code/`         | QR code generation                                              |
| `src/remote-page/`     | the phone page that remotely controls a TV                      |
| `src/sample-music/`    | the bundled sample tracks and their credits                     |
| `src/server-library/`  | the client of the optional library server                       |
| `src/share-page/`      | the page a share link opens                                     |
| `src/storage-quota/`   | recognising a full browser storage                              |
| `src/styles/`          | design tokens and global CSS                                    |
| `src/sw/`              | the service worker                                              |
| `src/testing/`         | helpers shared by tests, and the setup of browser test pages    |
| `src/tv-remote/`       | the protocol and controller between a TV and its remote         |
| `src/ui-kit/`          | UI behaviour the app shares with the standalone pages           |
| `src/video-export/`    | saving a slideshow as video                                     |
| `src/worker-requests/` | request and response messaging with a web worker                |
| `server/`              | the optional library server: routes, storage and share links    |
| `server/song-tags/`    | blanking the tags in a song that a link or a TV gets            |
| `server/tv/`           | the server's TV sessions: codes, events and routes              |
| `e2e/`                 | Playwright end-to-end cases                                     |
| `e2e/support/`         | helpers and fake servers for the end-to-end cases               |
| `eslint-rules/`        | custom lint rules                                               |
| `scripts/`             | checks, builds and CI helper scripts                            |
| `wasm/`                | Rust sources of the WebAssembly kernels                         |
| `deploy/`              | the container image, its proxy config and image tests           |
| `build/`               | Vite plugins and build-time configuration                       |

## Copy from

Start a new file of a kind from its reference and its test; an e2e case is its own test.

| Kind of change          | Source file                                                      | Its test                                                                  |
| ----------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------- |
| pure domain module      | `src/player/webgl/hex-color.ts`                                  | `src/player/webgl/hex-color.test.ts`                                      |
| Svelte screen component | `src/app/screens/slideshow/card-sheet/CardEntrancePicker.svelte` | `src/app/screens/slideshow/card-sheet/CardEntrancePicker.browser.test.ts` |
| server route            | `server/focus-routes.ts`                                         | `server/focus-routes.test.ts`                                             |
| e2e case                | `e2e/demo-slideshow.spec.ts`                                     | `e2e/demo-slideshow.spec.ts`                                              |
| custom lint rule        | `eslint-rules/magic-string-rule.ts`                              | `eslint-rules/magic-string-rule.test.ts`                                  |
| check script            | `scripts/docs-duty.sh`                                           | `scripts/docs-duty.test.sh`                                               |
