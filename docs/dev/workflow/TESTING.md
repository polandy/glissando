# Testing

A section of [WORKFLOW.md](../WORKFLOW.md), binding.

- **Test-first**: every behaviour starts as a failing test whose name reads as its specification.
  See it fail once, then make it pass. `scripts/test-first.sh` (in `npm run verify`, and the
  `test-first` CI job on a pull request) fails a branch whose first production change (`src/`,
  `server/`, `eslint-rules/`) has no test-only commit before it. Test paths: `*.test.ts`,
  `*.test.sh`, `e2e/` and `testing/` directories, `*-fixture(s).ts`,
  `*-harness.ts`, `*-harness-cards.ts`, `*-rig.ts`, `server/repository-contract*.ts`.
  The whole branch is exempt when every commit is `docs:`,
  `ci:`, `build:` or `chore(deps…):`. No commit message line exempts it: a refactor too starts
  with a test commit.
- **No test may race**: no sleeps, fixed waits or polling for an effect that only probably lands;
  no wall clock, no ambient randomness. Give the production code a seam (injected clock, a
  settled/completion signal) instead.
- **A held page clock moves with `page.clock.fastForward`**, never `runFor`, while the player
  runs: `runFor` steps every animation frame in between, and each is a software-rendered WebGL
  frame in the CI image — 2.5 s of page time took ~26 s of real time.
- **A case that steps many player frames shrinks the viewport first** (`setViewportSize`): a
  software-rendered frame costs its pixel count, and E2E-141's 104 frames at 1280×720 took 36 s on
  one CPU against 6 s at 320×180.
- **A case that measures how far media played** plays it on the held page clock too: a stand-in
  element whose position follows `performance.now` (E2E-132), never a real element's playback.
- **A value read once to compare** is read only after what changes it has landed — e.g. the
  found beat, which re-times the pictures (E2E-124).
- **An absence needs a positive signal** — assert what must still be there before what is gone.
- `scripts/e2e-absences.sh` (in the verify target) lists every `toHaveCount(0)` in `e2e/` and
  fails when a case has no positive assertion before it.
- **Coverage is measured, not gated**: `npm run coverage` runs the unit project with V8 coverage
  and prints a summary; no threshold exists yet.
- **Prove it can fail**: break the behaviour and watch exactly that case go red.
- **Every e2e file opens with `// Spec: docs/dev/<section>.md`** — the spec section its cases
  verify, so a spec change finds its cases.
- **E2e finds elements as a user does**: `getByRole`, `getByLabel`, `getByText`, scoped with
  `filter`; `data-testid` only for purely visual parts (wave bars, playhead, ghost) and for a
  readout whose changing text is what the case asserts. Never a CSS class or an xpath walk — a
  restyle must not break a test.
- **A flake under load** is reproduced and its fix proven by repeated overloaded runs in each
  engine: `scripts/browser-stress.sh <engine> <runs> <cpus> <workers> <files…>`.
- **A browser that dies under the browser tests**: the `vitest (webkit)` and `vitest (firefox)` jobs
  log `pw:browser,vitest:browser:playwright`. `the page crashed` there means the page's own process
  went down (a native crash or an out-of-memory kill), and the `[err]` lines before it are what the
  browser said. The file named by `Failed to run the test` is the one that page was starting or
  running. On a Linux host running the CI image, `coredumpctl list` shows native crashes with their
  stacks.
- **WebKit "Browser connection was closed" without a page crash** is WebKit's network process going
  down, and every page's socket with it. Terminating a module worker while its module still loads
  can corrupt that process's heap (`malloc_consolidate()` in the `[err]` lines). So a worker is
  terminated only once it has answered every request or failed (`WorkerPictureDecoder`), and a test
  that starts one waits for its reply first. A page that goes away ends its workers too, so every
  test page waits until each has sent a message or failed (`src/testing/browser-setup.ts`).
- **WebKit "the page crashed" while workers start** is another WebKit bug: a null pointer while the
  page handles a network response, in code that reports to the inspector (Playwright's connection).
  Workers that are never terminated trigger it too, so no worker lifetime avoids it. A worker that
  loads as a module graph makes one such response per module, so the browser tests' server bundles
  each module worker into one script (`src/testing/one-script-workers-plugin.ts`). It answers at the
  worker's own URL, so the URLs of models and wasm files inside a worker keep working, and in all three
  engines, whose tests share the server; the shipped build bundles its workers too. To check a
  new WebKit without the plugin, keep eight picture decode workers starting at a time on one CPU:
  the page crashed within 1,750 starts in Playwright's WebKit build 2359. The run goes silent first and may
  report the crash only minutes later, while the host writes the core dump (`CoreDumping: 1` in the
  web process's `/proc/<pid>/status`).
- **WebKit's e2e cases paint on the CPU** (why: `playwright.config.ts`). With
  `MESA_SHADER_CACHE_DISABLE=true` in the container, every run is a cold start.
- **Touch emulation** (`src/app/testing/coarse-pointer.ts`, `touch-input.ts`) leaves Chromium's
  page at `(hover: none)` for good: a file that uses it goes into `TOUCH_EMULATION_TESTS` in
  `vite.config.ts`, which runs on a Chromium page of its own.
