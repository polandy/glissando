# Working agreement

A section of [WORKFLOW.md](../WORKFLOW.md), binding.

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
  test-first counts as such ([Testing](TESTING.md)); both scripts take it from `scripts/is-test.sh`.
- **Fix-Class trailer**: every `fix` PR body (and so its squash commit) ends with
  `Fix-Class: <class>`, one of `stale-state` (a view or cache showing outdated data),
  `missed-mapping` (a case, key or id left out of a table or switch), `engine-difference`
  (browser, GPU or OS behaving differently), `layout` (sizing, overflow, responsive), `other`.
  The `pr-message` CI job enforces it on the PR; the hand-written squash message must carry the trailer too. `scripts/fix-classes.sh count --since 2026-12-01 --until 2026-12-31`
  counts the classes of fix commits, both dates inclusive whole days (`unclassified` = no trailer); the biggest class after four
  weeks is the one to attack structurally.
