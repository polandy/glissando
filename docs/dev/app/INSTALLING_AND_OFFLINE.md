# Installing and offline

The approved mockup: https://claude.ai/artifact/LBoKKSKY9qRJ3ntHCVaAVU. The service worker and
its update rule: ADR-0005; it leaves the Immich route (`immich/`) and the library route
(`api/library`, SERVER_LIBRARY.md) to the network, never caching their live data. Web app
manifest and icons in `public/`; the PNG icons come from `scripts/brand/icons.sh`.

- **The public installation**: every release (`release-please.yml`, job `pages`) publishes the
  build to GitHub Pages, https://polandy.github.io/glissando/ — a release, not every merge, so an
  installed app only offers released versions as updates. There is no server below it: Immich,
  server slideshows, share links and the TV remote never show (ADR-0013). It runs below a path,
  which E2E-053 covers with a second preview at `/glissando/`.
- **Deploying it**: GitHub can list a fresh artifact late, and `actions/deploy-pages` gives up on
  an empty list, so `scripts/wait-for-artifact.sh` holds the job until the uploaded artifact is
  listed, for at most 30 tries 2 s apart; a failing listing call fails the job at once. To deploy again, run the workflow by hand (Actions →
  release-please → Run workflow on `main`, or `gh workflow run release-please.yml`): it builds the
  latest published release's tag and deploys it, without release-please and the image. Do not
  re-run a failed `pages` job: it uploads a second artifact, which the deployment refuses.

- **Where**: only the start screen's status bar. Left a dot and a status line, right at most one
  action — never a banner or a pop-up of our own. A waiting new version is the one exception to
  its quiet look (approved mockup:
  https://polandy.github.io/glissando-assets/mockups/version-and-update/, variant A).
  The status line keeps at least 10 em, and never less than its longest word; where the action
  does not fit beside that, it takes its own line below, on the right.
- **Status line** (one of, first match):
  - _a new version waits_ (ADR-0005): the whole bar turns peach (`--gl-accent-tint`, taller,
    semibold), a peach dot with a halo, "New version ready · reload to switch, your slideshows
    stay as they are" (narrow: "New version ready"). The gear in the header carries a peach dot
    and is named "Settings · new version ready"; the settings repeat the offer at the version
    ([SETTINGS.md](SETTINGS.md)).
  - _insecure context_ (`http://<lan-ip>`, no service worker possible): lemon dot, "Online only ·
    no offline mode and no installing at this address" (narrow: "Online only · no offline
    mode"); action "Why?" opens a sheet: browsers allow offline use and installing only over a
    secure connection, slideshows stay stored on the device, the app itself needs the network to
    open; remedy: an `https://` address, or `localhost` on the device itself (at home e.g. Caddy
    or Tailscale).
  - _no connection_ (`navigator.onLine` is false, followed live by the `online` and `offline`
    events): lemon dot, "No connection · slideshows on this device still work" (narrow: "No
    connection · still works on this device").
  - _storage refused_ (the refusal was told, `persisted()` is still false, not running
    installed): lemon dot, "Offline · on this device, but not stored permanently" (narrow:
    "Offline · not stored permanently").
  - _running installed_ (display mode standalone, or iOS `navigator.standalone`): mint dot,
    "Installed · ready offline · stored on this device" (narrow: "Installed · ready offline").
  - otherwise mint dot, "Works offline · stored on this device" (narrow: "Works offline · on this device",
    which wraps inside the bar where the room is short).
- **Action** (first match): the filled accent button "Reload now" while a new version waits;
  while storage is refused and the app is not running installed, "How to keep it safe";
  otherwise the install hint while installing is possible, the app is not running installed and
  the hint is not dismissed.
- **Install hint**: a small button with the install icon plus a ✕ ("Hide hint", remembered per
  device). Where the browser offers an install prompt (`beforeinstallprompt`: Chrome, Edge,
  Samsung Internet) it reads "Install app" and opens that prompt; accepted, the app counts as
  installed. Elsewhere it reads "Install as app" and opens a sheet with the steps of that
  browser (`pwa/install-guide.ts`, from the user agent):
  - iPhone and iPad (every iOS browser): Share → "Add to Home Screen" → "Add".
  - Safari 17 or newer on the Mac: menu "File" → "Add to Dock…" → "Add".
  - Firefox on Android: menu ⋮ → "Add to Home screen" → "Add".
  - Firefox on the computer: titled "Firefox does not install apps"; Glissando still runs
    offline here at the same address; as its own window: open it in Chrome, Edge or Safari.
  - Chromium before its prompt arrived, Safari before 17 on the Mac, and any other browser: no
    hint.
- **Persistent storage refused** shows no dialog at the moment the first slideshow is created;
  the status line says it. "How to keep it safe" opens a sheet: "The browser may delete it when
  storage runs low.", the two remedies — "Install as app" (same action as the hint, only while
  installing is possible) and saving the slideshow as a `.glissando` file — and "Understood".
  Once the app is installed after a refusal, storage is requested again.
- **Running installed with a told refusal**: at startup storage is requested again, since
  browsers grant it to installed apps without asking.
- **Updates**: "Reload now" (or "Reload to update" in the settings) asks the waiting version to take over, then this tab reloads into the
  new version; other tabs keep running their version until their next start. E2E-139 runs the
  cycle with two real builds: the e2e preview on port 4175 serves a second build of the same
  sources, built as another commit, to a browser carrying a cookie
  (`e2e/support/next-build-plugin.ts`).

- **The demo slideshow** (approved mockup:
  https://polandy.github.io/glissando-assets/mockups/demo-card/, variant A): on the public
  installation only (`GLISSANDO_PUBLIC_INSTALL`, never on the self-hosted Docker image), an empty
  library shows a card, a play-icon cover above "See Glissando in action" over "Load demo
  slideshow →", above "New slideshow" and "Open .glissando file"; it hides once the library holds
  a slideshow and reappears once it is empty again. A tap downloads `GLISSANDO_DEMO_URL`
  (`build/demo-slideshow-config.ts`; defaults to the file published at `glissando-assets/demo/`,
  overridable for a LAN preview) and hands the bytes to the same import path a picked `.glissando`
  file takes (`app/start/demo-slideshow-flow.ts`). The demo file is never part of the bundle or
  the precache, so its size costs nothing until someone asks for it. While loading, the card's action line carries
  progress, "Loading demo… 12 of 31 MB", with a hairline bar along the card's bottom edge
  (indeterminate until the download's `Content-Length` is known; GitHub Pages sends the file
  gzip-encoded, so that length is the compressed one and the total grows to the bytes received).
  Offline, the card is disabled (dimmed) with the hint "Needs a connection — once loaded, the demo
  works offline." The whole file (about 32 MB) is downloaded before the import, which checks
  every medium before writing (ADR-0052). A download that fails, or that ends short of its
  `Content-Length` or of a whole ZIP directory, never reaches the import (whose "damaged" notice
  is for a truly damaged file): it is logged, toasts "Couldn't load the demo — try again" and
  returns the card to idle. The service worker leaves the download alone, as it answers only
  requests inside its scope (ADR-0005). The demo's rights note sits beside the file, in
  `glissando-assets/demo/README.md`.
- **Sample music** (library/SAMPLE_MUSIC.md, ADR-0042): on in every build, the public
  installation and the self-hosted Docker image alike; `GLISSANDO_SAMPLE_MUSIC=off` at build time
  (`build/sample-music-config.ts`, a Docker build argument) leaves it out, and
  `GLISSANDO_SAMPLE_MUSIC_URL` names where the tracks are fetched from. The tracks are never
  precached: offline, only those already on this device can be added.
- **What needs the Glissando server**: offline, the share link and the TV are disabled and say so;
  video, web page and file stay (share_link/IN_THE_APP.md, Without the server).

- **Double-click on a .glissando file** (`glissando-file/launched-files.ts`): the installed app
  registers as the program for `.glissando` (manifest `file_handlers`, type
  `application/x-glissando`, the app icon as file icon) — Chromium on the desktop only. Every
  double-clicked file opens in a new app window (`launch_handler` `navigate-new`, one window per
  file), so a running window, e.g. one playing a slideshow, stays as it is. The new window starts
  in the library and opens the file from there exactly as "Open file" does: overlay, toasts,
  notices, every format version; opening the same file again makes another copy ("Opened as …").
  Browsers without file handlers (Firefox, Safari, phones) show no trace of it; "Open file"
  stays the way there. The registration comes with installing, and updates with the manifest
  like any other file of a new version (ADR-0005).

- **Code split at route boundaries**: the picture and music editors and the TV's remote (`SlideshowEditorRoutes.svelte`),
  the Immich browser (`IntakeRoutes.svelte`) and the video export sheet (`ShareFlow.svelte`) load
  through `{#await import(...)}` behind a skeleton, so the start chunk (`index-*.js`) no longer
  carries their code. The service worker precaches every emitted chunk (ADR-0005), so they open
  offline. `route-chunks-guard.test.ts` fails on a static import of any of them.
  A chunk that fails to load (a stale cache after an update) reports the error and steps back
  (`ChunkLoadFailed.svelte`). `scripts/measure-first-paint.mjs <url> --phone` times the effect.
