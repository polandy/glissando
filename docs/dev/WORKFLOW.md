# Workflow

How a change is tested, branched, reviewed and merged. CLAUDE.md names the hard rules and points
here; this file is the full text.

## Testing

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
  Workers that are never terminated trigger it too, so no worker lifetime avoids it; it showed about
  once in 14,000 worker starts of the player's stress runs.
- **WebKit's e2e cases paint on the CPU** (why: `playwright.config.ts`). With
  `MESA_SHADER_CACHE_DISABLE=true` in the container, every run is a cold start.
- **Touch emulation** (`src/app/testing/coarse-pointer.ts`, `touch-input.ts`) leaves Chromium's
  page at `(hover: none)` for good: a file that uses it goes into `TOUCH_EMULATION_TESTS` in
  `vite.config.ts`, which runs on a Chromium page of its own.

## Working agreement

- **Never commit to `main`.** One git worktree per feature **beside** the checkout
  (`git worktree add -b <type>/<slug> ../glissando-<slug> origin/main`, never under `.claude/`)
  → PR → green CI → `/pr-review` on your own PR (start it unasked, right after CI is green; it runs in a forked
  agent that did not write the change, never inline in the implementing session) →
  **wait for the merge go-ahead**. Squash-merge with a hand-written Conventional Commit subject; `main` stays linear.
  After the merge, unasked: remove the worktree, delete the branch locally and remotely,
  `git fetch --prune`. The prompt for the next task goes only into the message reporting the
  merge, never while the PR is open.
- **Rewriting a feature branch is allowed**: catch up by merging `origin/main` (default); rebase
  only where it pays (e.g. restoring a test-first order) and push with `git push --force-with-lease`.
  Never rebase or force-push `main`. After a rewrite the review must be newer than the new head.
- **The merge is its own grant.** "Commit", "push", "open a PR" never authorise it; green CI is the
  stopping point. A go-ahead for one PR never carries to the next.
- **The shell's cwd is the hazard**: one `cd` into the main checkout persists, and a later commit
  lands there. Use `git -C <path>`; check `git branch --show-current` right before commit/push.
- **"Next free" ids race** (ADR numbers, e2e case ids): pick against live state — `git fetch`,
  open PRs, sibling worktrees — and re-check after merging `main` in. `scripts/e2e-ids.sh` (in
  the verify target) fails when two e2e cases share an id or a doc cites an id no case carries.
- `scripts/module-boundaries.sh` (in the verify target) fails on a module-boundary violation or import cycle not in the baseline; see ADR-0062.
- **One open feature PR per session.** Release PRs and other sessions' PRs don't count; avoid
  touching their files where possible.
- **One task per session, under ~150k context**; review/merge/clean-up run in a fresh session.
  A subagent past ~120k context or ~150 turns stops and returns a hand-off (branch, done, open,
  next command).
- **A feature PR is complete**: logic + the UI that exposes it + docs + an ADR when a real
  tradeoff was decided. Never "UI in a follow-up", never "docs later" — and never a spec- or
  ADR-only PR merged ahead of its code.
- **UI: mockup first**, within `docs/dev/design-concept.md`. A UI feature starts as an interactive HTML mockup published as an
  Artifact — clickable states, variants side by side, phone and desktop widths (reference
  device Pixel 9 Pro, every width must look good); specs and code follow only after the owner
  approves it. A UI change ships a running
  e2e case, written **after** the owner's OK on the built change, in the feature's own PR.
  Judge rendering from pixels (a screenshot), never by reasoning about the stylesheet; a UI PR
  shows its change as 2–3 small cropped screenshots, not prose — hosted on a branch
  `assets/pr-<n>-<slug>` of this repo, linked by commit SHA, and never committed on the feature
  branch.
- **Before push**: the verify target plus every job the diff can obviously break (the affected
  e2e cases). The rest stays on GitHub, without
  watch-polling. Targeted checks (one failing test, a suspected flake, one e2e case) run locally
  first in the pinned image — the owner's machine is faster than the CI runners; rerun on GitHub
  only after the local run answered the question.
- **Every workflow job sets `timeout-minutes`**, at about three times its slowest run, so a hung job
  frees its runner instead of holding it for 6 h.
- **English throughout** — code, comments, docs, commits, PR text. The owner's German is
  translated, never quoted. German only as content (UI copy, seed data).
- **No attribution lines**: no `Co-Authored-By`, no "Generated with" — not in commits, squash
  subjects or PRs. This overrides the harness's attribution reminder; before a push,
  `git log origin/main..HEAD --format=%B | grep -i co-authored` is empty.
- **Conventional Commits** with exactly `feat`, `fix`, `docs`, `chore`, `refactor`, `test`, `ci`
  (`build:` only from Dependabot), type by user-facing impact; releases by release-please.
- **Docs duty**: `docs/dev/docs-duty.map` maps code paths to the documents they are specified in;
  a PR that changes a mapped non-test file without changing one of its documents is red
  (`scripts/docs-duty.sh`, the `docs-duty` CI job, a step of `npm run verify`). A change that
  needs no doc says so with a `Docs-Exempt: <code prefix>: <reason>` line in the PR body. Test code is what
  test-first counts as such (Testing above); both scripts take it from `scripts/is-test.sh`.
- **Fix-Class trailer**: every `fix` PR body (and so its squash commit) ends with
  `Fix-Class: <class>`, one of `stale-state` (a view or cache showing outdated data),
  `missed-mapping` (a case, key or id left out of a table or switch), `engine-difference`
  (browser, GPU or OS behaving differently), `layout` (sizing, overflow, responsive), `other`.
  The `pr-message` CI job enforces it on the PR; the hand-written squash message must carry the trailer too. `scripts/fix-classes.sh count --since 2026-12-01 --until 2026-12-31`
  counts the classes of fix commits, both dates inclusive whole days (`unclassified` = no trailer); the biggest class after four
  weeks is the one to attack structurally.
