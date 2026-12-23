# ADR-0066: Glissando's player ships as an embed library, `glissando-embed`

**Status:** accepted (owner 2026-12-20)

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

`node scripts/measure-embed.mjs [--modules] [--timing]` bundles each part as ESM with Vite, each
worker as a file of its own, and reports raw and gzip (level 9) sizes by kind (script,
WebAssembly, model) and the modules each part pulls in; `--timing` runs the focus detectors in
Node on synthetic pictures (`scripts/measure-embed-focus.mjs`). Measured at 0a9740cc (main
f4fbfd8d plus this ADR):

| Part                                                          | Raw         | gzip            |
| ------------------------------------------------------------- | ----------- | --------------- |
| compose (`composeSlideshow`, `buildStoredSlideshow`)          | 27.4 KiB    | 10.2 KiB        |
| player (`createPagePlayer`, `createPageView`, music output)   | 100.2 KiB   | 32.9 KiB        |
| **embed** (both, one bundle + decode worker file)             | 127.4 KiB   | **42.6 KiB**    |
| of which the decode worker (`picture-decode-worker.js`)       | 0.6 KiB     | 0.4 KiB         |
| **focus** part, script: detector client 2.2 + worker 21.5 KiB | 23.7 KiB    | 9.1 KiB         |
| focus part, WebAssembly: `object-kernels.wasm` (ADR-0060)     | 22.8 KiB    | 9.2 KiB         |
| focus part, model: face cascade `facefinder.bin` (ADR-0012)   | 234.0 KiB   | 227.8 KiB       |
| focus part, model: object network `yolox-nano.bin` (ADR-0036) | 3 573.6 KiB | 3 304.3 KiB     |
| **shipped total**, embed + focus, without page assets         | 3 981.5 KiB | **3 593.0 KiB** |
| beside it: `page.css` 1.1 KiB, all tokens 3.2 KiB (gzip)      |             |                 |
| beside it: caption font (woff2, does not compress further)    | 35.3 KiB    | 35.4 KiB        |

The models are float weights and barely compress; the object network alone is 92% of everything
the embed ships. There is no ONNX runtime to ship: the runner is Glissando's own (ADR-0036), the
kernels are the 23 KiB Rust module (ADR-0060).

Focus timing, `--timing`, in Node 26.9 through Vite's SSR loader on an Intel(R) Core(TM) i5-7300U CPU @ 2.60GHz
laptop, on synthetic 480 × 320 pictures (the app's thumbnail bound) without faces, so each runs
the face cascade, the object network and the scenery heuristic (ADR-0037). Medians of five runs:

| Step                                                   | Flat grey | Seeded noise | Blue sky over grass |
| ------------------------------------------------------ | --------- | ------------ | ------------------- |
| faces (pico cascade)                                   | 33 ms     | 171 ms       | 131 ms              |
| objects (YOLOX-nano on the WASM kernels)               | 289 ms    | 376 ms       | 461 ms              |
| scenery                                                | 55 ms     | 17 ms        | 10 ms               |
| **one picture**, WASM kernels                          | 383 ms    | 566 ms       | 667 ms → scenery    |
| one picture, TypeScript runner (the fallback, one run) | 8 364 ms  | 10 665 ms    | 8 360 ms            |

Loading the models from bytes already in memory (cascade unpack, ONNX parse, kernels instantiated,
weights copied) took 66–119 ms. Time to the first result is therefore the download of the models
(3.5 MiB gzip: about 0.6 s at 50 Mbit/s, 3 s at 10 Mbit/s) plus about 0.1 s plus one picture. A
picture with a face skips the object network: faces alone take 33–171 ms and need only the
228 KiB cascade. These Node figures are slower than a browser's (ADR-0060 measured the TypeScript
runner at 1.40 s per picture in Chrome on a desktop, about 5–6 s on a phone); the ratio between
the WASM kernels and the TypeScript runner, 13–22× here, is what the decisions below rest on.

The embed graph (155 modules: `src/player` 90, `src/compose` 38, `src/export-player` 8,
`src/ui-kit` 6, `src/library` 5, `src/loudness` 3, `src/places`, `src/beats`,
`src/dom-exception`, `src/html-export/page-contract` one each) imports **no** Svelte, no
`.svelte` file, nothing from `src/app`, `src/sw` or storage, and its code mentions neither
`indexedDB`, `serviceWorker` nor `WebAssembly`. It does not reach `src/focus/` or the libav
import: compose takes focus as a `ReadonlyMap<id, PictureFocus>` and is pure TypeScript, so no
decoupling is needed in it. The focus part is a graph of its own (the detector client is 4
modules; the worker brings `src/focus/` and its models); WebAssembly appears only there.

What must change before the facade (G2) can sit on top, all inside `src/export-player/`:

1. **The decode worker is inlined.** `page-player.ts` imports it as `?worker&inline`, a `blob:`
   worker a host CSP with `worker-src 'self'` refuses. The worker factory becomes a parameter of
   `createPagePlayer`; the exported page passes the inline one, the embed one built from the
   host's `assetBaseUrl` (`new Worker(new URL("decode-worker.js", assetBaseUrl), { type: "module" })`).
2. **The view builds into `document.body`.** `createPageView` needs a container element.
3. **`page.css` styles `html`, `body` and bare class names** (`.stage`, `.card`) and the build
   prepends tokens to `:root`. The embed's stylesheet hangs every rule and token under one root
   class; the exported page keeps its own.
4. **No close or picture events.** `PageView` has no close control and the player reports time,
   not pictures; `onPicture` is derived from the `slide` hook, which tells the slide the player
   has reached, a close button and `Esc` are added for the embed only.
5. **`OpenPicture` takes no `AbortSignal`.** The player's loader gets a signal it aborts on
   dispose and on a skipped picture, so a host can cancel its request.
6. **Fonts:** the exported page carries the caption font as a `data:` URL in its `@font-face`
   and `page-start.ts` waits for it, because captions are drawn into the picture. The embed ships
   the font as a file the host serves (`font-src 'self'`). Beside it comes
   Bricolage Grotesque 700 for the title card, which takes the app's default style "modern"; the
   fonts of the styles the embed does not compose are not shipped.
7. **The slideshow is fixed once shown.** Focus found while the slideshow plays must reach the
   pictures not yet on screen. The player gains `updateUpcoming(page)`: it takes a page composed
   again with the same timeline (same slides, starts and durations; only Ken Burns
   differs) and swaps the motion of slides that have not begun, without reloading
   pictures or moving the clock. It refuses a page whose timeline differs.

And inside `src/focus/`, for the focus part (the app's worker entry keeps its behaviour):

8. **Model and kernel URLs are build-time `?url` imports.** The embed's worker entry takes them
   from `assetBaseUrl` in its first message.
9. **Both models load when the worker starts.** The embed's entry loads the face cascade on the
   first detection and the object network only for the first picture without a face, so a set
   where every detected picture has a face never downloads the 3.3 MiB network.
10. **The worker detects on a prepared 480 px thumbnail.** The embed's worker downsizes the picture
    it is handed to the thumbnail bound itself (drawn onto a canvas, as the import draws thumbnails) and measures
    sharpness on screen (ADR-0061) on the full picture.

And once more in `src/export-player/`:

11. **The page player is bound to the window.** The caption inset is measured from the window's bottom
    edge, full screen takes the document element, and keys and pointer moves are heard on the
    document. In a host's page they act only inside the player's own container: the inset is
    measured in the stage, and full screen, keys and pointer belong to the view's root, which is the
    document element for a whole page and the container for the embed. The embed's root also takes
    the focus a hidden button loses, so a key pressed after Play still arrives.

The page player's listeners (pointer, keys, the stage's size) are tied to its lifetime through an
`AbortController` and end on `dispose`.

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
  ADR-0050), `locale`, and later `music`. Faces become `focus{kind: "subject"}` (below).
- `EmbedHost`: `openPicture(key, signal): Promise<Blob>` (later `openSong`), `assetBaseUrl`
  (where the host serves the package's files: workers, kernels, models, font), `labels`, a
  partial map that overrides the built-in control words so the host keeps its glossary,
  `focus` (`"detect"`, the default, or `"off"`), an optional `focusCache` (below) and
  `onLog(message)`, where the embed reports what it could not do (a picture skipped, a step of
  focus detection unavailable) instead of failing silently.
- `EmbeddedSlideshow`: `pictureCount`, `onPicture(index)`, `onClose(reason: "user" | "host" |
"error", lastIndex)` fired once, `close()`.
- Input is validated at the boundary: `EmbedInputError` names the path and the value (picture
  count bounds, sizes > 0, unique keys, faces inside 0..1). A picture that fails to load is skipped
  as in the server slideshow (ADR-0018).
- No global side effects: no service worker, no IndexedDB, network only through `host`, no global
  CSS, keys only while the slideshow is open.

**Focus detection comes along, as an optional part loaded lazily.** Subject-aware Ken Burns
(`autoKenBurns`, its zoom capped by sharpness on screen, ADR-0061), portrait pairs aimed at their
subjects and the picture moves behind title and chapter cards all read `PictureFocus`; without it every picture gets the centred
move. The embed therefore ships the focus worker, the kernels and both models, and uses them as
follows:

- **When it loads.** Nothing of it loads at `import` or mount. When the slideshow starts, the
  embed looks at each picture's focus in this order: the host's faces, then the host's cache;
  only if some picture is still without focus or sharpness does it `import()` the focus part
  (9 KiB gzip of script) and start its worker. The worker downloads the cascade on its first
  detection and the object network on the first picture without a face (seam 9). With
  `focus: "off"` none of it loads and the embed composes with the host's faces or none.
- **Files from the host's origin.** The package ships `focus-worker.js`, `object-kernels.wasm`,
  `facefinder.bin` and `yolox-nano.bin` beside `decode-worker.js`; the host serves them under
  `assetBaseUrl` from its own origin. Nothing is fetched from elsewhere and nothing is inlined
  as `blob:` or `data:`. The host should serve them with a long cache lifetime: their names do
  not change within a package version.
- **The host's CSP.** `worker-src 'self'` for both workers; `connect-src 'self'` for the worker's
  `fetch` of the models and kernels; `script-src 'wasm-unsafe-eval'` to compile the kernels.
  Without `'wasm-unsafe-eval'` (or without WebAssembly SIMD)
  the kernels fail to compile and the embed **skips the object step**, faces and scenery only:
  unlike the app it does not fall back to the TypeScript runner, which takes 13–22× as long per
  picture (seconds on a phone) and would compete with playback for the CPU while the slideshow
  is being watched. The embed reports which way it ran through the host's `onLog`.
- **What runs in the worker.** Everything but scheduling: decoding and downsizing the picture,
  the face cascade, the object network on the kernels, the scenery heuristic, sharpness on
  screen, and the picture's colours (the card veil; `GREY_PICTURE_COLOURS` until known). The
  main thread posts `Blob`s and receives `PictureFocus`; it schedules in play order from the
  current picture, one picture at a time, a few pictures ahead of the player, and ends the worker
  when nothing is left (as `FOCUS_WORKER_IDLE_END_MS`, ADR-0060). Each picture is opened once:
  the embed's loader keeps the `Blob` it got from `openPicture` for both the player and the
  detector while the picture is inside that window.
- **Never blocks playback.** The slideshow composes and starts with what is known; a result for a
  picture not yet on screen recomposes the slideshow and reaches the player through
  `updateUpcoming` (seam 7). A picture reached before its result plays with the centred move.
  So a first viewing of a large set may show its first pictures without detected focus; a
  second one, with the cache, shows all of it.
- **Cache through the host, never in the embed.** The embed keeps no IndexedDB and no storage.
  `focusCache` is `{ load(keys): Promise<ReadonlyMap<key, EmbedFocusRecord>>; save(key, record) }`.
  `load` is called once at start for every picture; `save` after each result. An
  `EmbedFocusRecord` is a JSON value the host stores and returns verbatim and must not read; it
  carries the detector version (`FOCUS_DETECTOR_VERSION`, ADR-0041) and the faces it was found
  with, so the embed discards a record that is unreadable or whose basis differs and uses an
  outdated one until its new result arrives, as the app does. The host keys it by something that
  changes with the picture's content (Nextcloud: file id and etag). Without `focusCache` every
  viewing detects again; the record's shape is internal and versioned, so it never breaks the
  contract.
- **Host faces win; they are not merged with detection.** A picture with `faces` (at least one)
  gets `focus{kind: "subject"}` from them, the boxes grouped as the detector's are
  (`groupFocusBox`, ADR-0029), and is never run through the cascade or the network; only its
  sharpness on screen is measured, which needs no model. Reasons: faces from the host (XMP MWG
  regions) are curated by a person or a stronger detector and include profiles and small faces
  pico misses; a pico false positive merged in would pull the frame off a tagged person, and a
  merge needs a duplicate threshold there is nothing to calibrate against; the app already gives
  Immich's faces the same precedence (ADR-0041); and a face-tagged set never downloads a model.
  The cost: a person nobody tagged is not aimed at when someone else in the picture is. Absent
  or empty `faces` mean "not known" (XMP without regions says nothing about faces) and the
  picture is detected.

**Further analysis the composer uses, and whether it comes along:**

- **Beats (ADR-0021) and loudness (ADR-0040; energy pacing, ADR-0046):** yes, with music (G5).
  Both are TypeScript in a worker of their own (`src/music-analysis/`) on PCM from Web Audio's
  `decodeAudioData`; no WebAssembly, no model. Results go through the same kind of host cache.
- **Picture colours:** yes, in the focus worker's pass (above); the card veil needs them.
- **Sharpness on screen (ADR-0061):** yes, part of the focus part.
- **libav (the import's FLAC conversion):** no. The embed plays songs the browser decodes.
- **Culling (blur, duplicates, `src/culling/`):** no. It chooses pictures at import; the host
  chooses which pictures to play.
- **Places (chapters by place, the 840 KiB GeoNames table):** not now. It needs coordinates in
  the input; a later contract addition, the table then served under `assetBaseUrl` like the
  models.

**Workers as files.** The package ships `decode-worker.js` and `focus-worker.js` next to its
module; the host serves them from its own origin under `assetBaseUrl` (`worker-src 'self'`).
Pictures are `blob:` URLs. Music, when it comes, needs `media-src blob:` or Web Audio over
`connect-src 'self'`.

**Versioning.** The package follows SemVer and its major is `EMBED_CONTRACT_VERSION`; it bumps
only when the facade's types break. `mountSlideshow` refuses an input whose `contract` it does
not know. The internal `Slideshow` JSON and its format version (ADR-0054) are behind the facade
and never break the contract. Contract tests: fixtures under `docs/dev/embed/fixtures/` (input →
slide order, durations, face → Ken Burns target, host faces over detection, a record of another
basis or detector version discarded) and a browser test with a fake host (focus found for a later
picture reaches it, `focus: "off"` loads no model, a refused `'wasm-unsafe-eval'` skips objects).

**Distribution: a tarball attached to a GitHub release**, built by CI and released by
release-please as its own component (`embed`, tag `glissando-embed-v<version>`) beside the app.
The host pins the tarball's URL; npm writes its integrity into the host's lockfile, so it stays
"pinned and verified by hash" without a public registry. No npm publish.

**What stays private:** the app, its storage and service worker, the Glissando server, the import
pipeline and the app's `FocusPass` (the embed schedules on its own), video export and the `.glissando` writer (later contract additions may expose
the last two through the facade, never their internals), and every module behind `src/embed/`. A
lint rule keeps `src/embed/` from importing `src/app`.

## Consequences

- The host loads about 43 KiB gzip of script plus up to 40 KiB of CSS and caption font when a
  slideshow starts, and 25 KiB more for the title card's font when it has a title. With focus
  detection on and nothing known: 9 KiB more script, the 9 KiB kernels, the 228 KiB cascade and, on the first picture without a face, the 3.3 MiB object network — about
  3.6 MiB gzip in all, once per browser cache. With host faces or the host cache covering every
  picture, it is 9 KiB of script and no model.
- The host's CSP must allow `'wasm-unsafe-eval'`, `worker-src 'self'` and `connect-src 'self'`
  for the full detection; without the first, objects are skipped and faces and scenery remain.
- `src/export-player/` gains seams 1–7 and 11 and `src/focus/` seams 8–10 before the facade lands; the
  exported page keeps its inline worker and its own stylesheet, the app keeps its focus worker,
  its TypeScript fallback and its `FocusPass`, and neither may change behaviour.
- Composing with focus must not change the timeline (only Ken Burns); a
  contract test pins it, because `updateUpcoming` depends on it.
- The package carries the models' licences (`LICENSE-facefinder.txt`, `LICENSE-picojs.txt`,
  `LICENSE-yolox.txt`, the kernels' `LICENSE-rust-core.txt`) and the fonts' (`OFL-instrument-sans.txt`,
  `OFL-bricolage-grotesque.txt`) beside the files.
- A second release-please component and a CI job that builds and attaches the tarball; a smoke
  test installs it into a fixture project and mounts a slideshow.
- Internal refactors stay free as long as the contract tests pass; a change that breaks them is a
  new major and an owner decision.
