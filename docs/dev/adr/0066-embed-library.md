# ADR-0066: Glissando's player ships as an embed library, `glissando-embed`

**Status:** proposed

## Context

A photo app that runs inside Nextcloud wants to play the pictures the user is looking at as a
Glissando slideshow, in its own page, without a Glissando server and without the pictures leaving
Nextcloud. The owner approved embedding Glissando's player as a versioned library rather than
pointing at the Glissando app or proxying pictures through its server.

What would be embedded already exists without Svelte: the exported HTML page's script
(`src/export-player/`, docs/dev/HTML_EXPORT.md) wires `createPageView` and `createPagePlayer`
over the WebGL2 player, and the slideshow it plays comes from `buildStoredSlideshow` →
`composeSlideshow` (`src/compose/`). The question is how much of that a host would load, what it
drags along, and what contract it gets.

### Measurement

`node scripts/measure-embed.mjs [--modules]` bundles each part as ESM with Vite, the decode worker
as a file of its own, and reports raw and gzip (level 9) sizes and the modules each part pulls in.
Measured on main at f4fbfd8d:

| Part                                                        | Raw       | gzip         |
| ----------------------------------------------------------- | --------- | ------------ |
| compose (`composeSlideshow`, `buildStoredSlideshow`)        | 27.4 KiB  | 10.2 KiB     |
| player (`createPagePlayer`, `createPageView`, music output) | 100.2 KiB | 32.9 KiB     |
| **embed** (both, one bundle + worker file)                  | 127.4 KiB | **42.6 KiB** |
| of which the decode worker (`picture-decode-worker.js`)     | 0.6 KiB   | 0.4 KiB      |
| beside it: `page.css` 1.1 KiB, all tokens 3.2 KiB (gzip)    |           |              |
| beside it: caption font (woff2, does not compress further)  | 35.3 KiB  | 35.4 KiB     |

The graph (155 modules: `src/player` 90, `src/compose` 38, `src/export-player` 8, `src/ui-kit`
6, `src/library` 5, `src/loudness` 3, `src/places`, `src/beats`, `src/dom-exception`,
`src/html-export/page-contract` one each) imports **no** Svelte, no `.svelte` file, nothing from
`src/app`, `src/sw` or storage, and its code mentions neither `indexedDB`, `serviceWorker` nor
`WebAssembly`. Focus detection (ONNX/WASM, `src/focus/`) and the libav import are not reached.
Compose is pure TypeScript; no decoupling is needed in it.

What must change before the facade (G2) can sit on top, all inside `src/export-player/`:

1. **The decode worker is inlined.** `page-player.ts` imports it as `?worker&inline`, a `blob:`
   worker a host CSP with `worker-src 'self'` refuses. The worker factory becomes a parameter of
   `createPagePlayer`; the exported page passes the inline one, the embed one built from the
   host's `workerUrl` (`new Worker(workerUrl, { type: "module" })`).
2. **The view builds into `document.body`.** `createPageView` needs a container element.
3. **`page.css` styles `html`, `body` and bare class names** (`.stage`, `.card`) and the build
   prepends tokens to `:root`. The embed's stylesheet hangs every rule and token under one root
   class; the exported page keeps its own.
4. **No close or picture events.** `PageView` has no close control and the player reports time,
   not pictures; `onPicture` is derived from `pictureStarts` and the `changed` hook, a close
   button and `Esc` are added for the embed only.
5. **`OpenPicture` takes no `AbortSignal`.** The player's loader gets a signal it aborts on
   dispose and on a skipped picture, so a host can cancel its request.
6. **Fonts:** the exported page carries the caption font as a `data:` URL in its `@font-face`
   and `page-start.ts` waits for it, because captions are drawn into the picture. The embed ships
   the font as a file the host serves (`font-src 'self'`).

Document-level listeners (`pointermove`, keys, `resize`) are already tied to the player's
lifetime through an `AbortController` and end on `dispose`.

## Options

1. **The library (`glissando-embed`).** The host imports a facade lazily and keeps its own origin,
   session and permission checks; Glissando's server is not involved.
2. **An `<iframe>` of the Glissando app or of a share link.** No library, but pictures leave the
   host or need a cross-origin bridge, and the host's CSP must frame another origin.
3. **The host writes a `.glissando` file or an exported HTML page.** Works today, but is a
   download, not "play this view".

## Decision

Option 1. The only public surface is `src/embed/index.ts`; everything else stays internal.

**Facade.** `mountSlideshow(container, input, host): EmbeddedSlideshow`.

- `EmbedInput`: `contract` (the contract version, today `1`), `pictures` in play order (`key`
  opaque to Glissando, upright `width`/`height`, optional local `capturedAt`, optional `faces`
  as boxes in 0..1), optional `title` (title card), `startAt`, `pace` (`"calm" | "lively"`,
  ADR-0050), `locale`, and later `music`. Faces become `focus{kind: "subject"}` as in ADR-0013.
- `EmbedHost`: `openPicture(key, signal): Promise<Blob>` (later `openSong`), `workerUrl`, and
  `labels`, a partial map that overrides the built-in control words so the host keeps its
  glossary.
- `EmbeddedSlideshow`: `pictureCount`, `onPicture(index)`, `onClose(reason: "user" | "host" |
"error", lastIndex)` fired once, `close()`.
- Input is validated at the boundary: `EmbedInputError` names the path and the value (picture
  count bounds, sizes > 0, unique keys, faces inside 0..1). A picture that fails to load is skipped
  as in the server slideshow (ADR-0018).
- No global side effects: no service worker, no IndexedDB, network only through `host`, no global
  CSS, keys only while the slideshow is open.

**No WASM, no focus detection.** The embed composes with the faces the host hands over or none;
the ONNX runner and the object kernels stay in the app. The host's CSP needs no
`wasm-unsafe-eval`.

**Worker as a file.** The package ships `decode-worker.js` next to its module; the host serves it
from its own origin and passes `workerUrl` (`worker-src 'self'`). Pictures are `blob:` URLs.
Music, when it comes, needs `media-src blob:` or Web Audio over `connect-src 'self'`.

**Versioning.** The package follows SemVer and its major is `EMBED_CONTRACT_VERSION`; it bumps
only when the facade's types break. `mountSlideshow` refuses an input whose `contract` it does
not know. The internal `Slideshow` JSON and its format version (ADR-0054) are behind the facade
and never break the contract. Contract tests: fixtures under `docs/dev/embed/fixtures/` (input →
slide order, durations, face → Ken Burns target) and a browser test with a fake host.

**Distribution: a tarball attached to a GitHub release**, built by CI and released by
release-please as its own component (`embed`, tag `glissando-embed-v<version>`) beside the app.
The host pins the tarball's URL; npm writes its integrity into the host's lockfile, so it stays
"pinned and verified by hash" without a public registry. No npm publish.

**What stays private:** the app, its storage and service worker, the Glissando server, the import
and focus pipelines, video export and the `.glissando` writer (later contract additions may expose
the last two through the facade, never their internals), and every module behind `src/embed/`. A
lint rule keeps `src/embed/` from importing `src/app`.

## Consequences

- The host loads about 43 KiB gzip of script plus up to 40 KiB of CSS and font, only when a
  slideshow starts.
- `src/export-player/` gains the six seams above before the facade lands; the exported page keeps
  its inline worker and its own stylesheet and must not change behaviour.
- A second release-please component and a CI job that builds and attaches the tarball; a smoke
  test installs it into a fixture project and mounts a slideshow.
- Internal refactors stay free as long as the contract tests pass; a change that breaks them is a
  new major and an owner decision.
