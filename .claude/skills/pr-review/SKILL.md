---
name: pr-review
description: Quality review of a pull request — docs/ADR sync, conformance to CLAUDE.md and docs/dev/CODING_PRINCIPLES.md, implementation quality, test coverage against the diff, the UI delivery loop, CI status (fix failures) and branch freshness. Posts the verdict as a PR comment. Use when asked to review a PR by number or branch, and unasked right after opening your own PR.
argument-hint: <PR number, branch or "local diff">
context: fork
agent: general-purpose
---

# PR quality review

This skill runs in a forked agent that sees `CLAUDE.md` and the repository, never the author's
conversation. It judges the pull request as it stands, not the session's intentions; the caller
gets the verdict back as the result. Everything it needs comes from the arguments and the repo.

Review the PR in `$ARGUMENTS` (a number or a branch; `local diff` reviews the uncommitted and
unpushed changes of the working tree against `origin/main` and skips the PR-only steps: CI,
freshness and posting; with no argument, the current branch's PR via `gh pr view`). Work through every section in order, fix what the instructions say to fix, hunt
for real findings rather than rubber-stamping, and finish with a verdict.

## 0. Gather context

- `gh pr view <PR> --json title,body,baseRefName,headRefName,mergeStateStatus,statusCheckRollup`
  and `gh pr diff <PR>` in one call. Work in the PR's worktree (`../glissando-<slug>`) if one
  exists; use `git -C`, never `cd` into the main checkout.
- Read the PR description and any linked ADR first — the review checks the code _against its
  stated intent_.
- **The standard is the files, not this skill**: `CLAUDE.md` (Testing, Working agreement, Code
  rules) and `docs/dev/CODING_PRINCIPLES.md`. If they changed in this PR, the files win. Read
  only the sections the diff touches.

## 1. Docs ↔ implementation

- Every behaviour change updates the matching `docs/dev/` spec section and, when visible to a
  user, the user docs — in this PR. Check the reverse too: no doc describes behaviour the PR
  removed or changed.
- Comments on touched code describe the current state only; no history narration.
- A `feat` PR changes `whatsnew.md` or says `Whats-New: none (<reason>)` in its description (the `whatsnew` skill).

## 2. ADRs (`docs/dev/adr/`)

- A real tradeoff decided without an ADR → finding. An ADR for a mechanical change → finding.
- A contradicted existing ADR needs a status update, or the PR changes.
- A shipped ADR's decision matches what the code does. Its number is still free on `main`.

## 3. Implementation quality

Apply `CODING_PRINCIPLES.md` to the diff. The judgement calls beyond a flat rule:

- Small files (split past ~300 lines), names that reveal behaviour, no dead code.
- Comment verbosity: flag comments that narrate, restate the code or duplicate an ADR.
- Error handling fits the call site: context kept when propagated; a fatal error not merely logged.
- Pure logic stays pure; I/O at the edges; no ambient clock/randomness; no ordering races.
- A new dependency carries its justification and an exact, hash-verified pin.

## 4. Tests

- **Spec ↔ e2e, both ways.** Every spec section or criterion the diff adds or changes names its
  e2e case (`E2E-NNN`) in the review table, or says in one line why unit/browser is the right
  layer. A flow across client and server, or a file/system change (import, export, `.glissando`
  open, service worker), needs e2e. Reverse: grep `e2e/` for cases still asserting behaviour the
  PR changed or removed and `docs/` for citations of a case it renamed or deleted — update them
  in this PR. A new e2e case or file without a spec reference (a comment naming the section) is
  a finding.
- **Spec sentence vs assertions**: read the sentence next to the case's assertions; the headline
  case is mutation-proven (break the behaviour, watch exactly that case go red). The two halves
  of a behaviour (write and read), and one rule in N places, are N cases; a helper that tolerates
  both states is no assertion.
- **e2e still owed** (UI change awaiting the owner's OK, a flow not yet driven) makes the PR **not
  ready**. If it is merged anyway, list every debt as `e2e owed: <spec section> — <flow>` in the
  verdict and add each to `TODO.md`.
- Every new behaviour has a driving test with a behaviour-revealing name; every bug fix a test
  that fails without it; safety rules have their failure paths covered.
- No timing-dependent test; every absence assertion has a positive signal. For a new key case,
  break the behaviour once and confirm it goes red.
- Run the verify target from `CLAUDE.md` § Commands (via a `sonnet` subagent if it is long). A red
  lint or test is a fix-it, not an FYI.

## 5. UI changes

- Mockup approved by the owner before the code? Owner's OK on the built change before the e2e
  case was written? A missing OK is a **blocker**, not something to skip.
- The UI change has a running e2e case asserting what is rendered; case ids unique on the base
  and every id a doc cites exists (`scripts/e2e-ids.sh`).
- The PR shows the change as small cropped screenshots.

### 5a. Design concept

Trigger: the diff touches `*.svelte`, `*.css`, `src/styles/tokens.css`, icons, on-screen copy or
layout under `src/`. Else the verdict says "UI: not touched".

First binding source: `docs/dev/design-concept.md` — its principles and checklist, plus the
section files under `docs/dev/design-concept/` the diff touches (Layout, Tokens, Depth and motion,
Components, Patterns, Interaction, Copy and tone, Accessibility); the mockup
`docs/dev/design-concept/index.html` shows every component and state. Where another source
disagrees, the concept wins.

Secondary sources, for the detail the concept does not repeat: `docs/dev/BRAND.md` (Type, Colours,
Icons, touch targets), `docs/dev/COPY.md` (the glossary), `docs/dev/app/SCREENS.md`,
`NAVIGATION.md`, `WAITING_AND_ERRORS.md`, `THEMES.md` and the spec of the touched screen under
`docs/dev/app/`, the approved mockup (`docs/dev/workflow/WORKING_AGREEMENT.md` § UI), UI ADRs in `docs/dev/adr/`.
Grep the heading, read that range only, never the whole doc.

Check the change against them, by the concept's checklist (`design-concept.md` § Checklist):

- Tokens: colour, type, icon, spacing, radius, layer and motion from `tokens.css` / the concept,
  no raw value (`CODING_PRINCIPLES.md` §4).
- Reuse: existing components and patterns, no new look-alike.
- Interaction: touch targets ≥ `--gl-hit-min`, no layout shift after an action, keyboard
  shortcuts, loading / empty / error states.
- States: default, hover, focus, active, disabled, loading, empty and error where they can occur.
- Undo or confirm per the concept's rule; one primary action per view.
- Wording and tone per the concept's Copy and tone and the COPY.md glossary.
- Accessibility: contrast, names, announcements, reduced motion.
- Phone (Pixel 9 Pro) and desktop, judged from the PR's screenshots, not the stylesheet.

A deviation without an ADR or an approved mockup covering it is a **blocker**. A deliberate new
pattern updates the concept and its mockup in the same PR; a fixed item leaves
`design-concept/FOLLOW_UPS.md`, and a pre-existing departure listed there is not a finding. No cheap deterministic check exists for raw
values; `src/app/guards/*touch-targets.browser.test.ts` covers touch targets (run in verify/CI).

## 6. CI — fix failures

`gh pr checks <PR>`. All green. If red: read only the failures (the CI-failures script from
`CLAUDE.md` § Commands), fix on the PR branch, verify locally, commit (allowed Conventional Commit
types only), push. Repeat until green. Check once, don't watch-poll.

## 7. Branch freshness

`git fetch origin && git rev-list --count <head>..origin/<base>`. If behind, **merge** the base in
by default and push. A rebase onto the base is allowed where it pays (e.g. restoring a test-first
commit order), pushed with `git push --force-with-lease`; never force-push main. A review must be
newer than the rewritten head. Then re-run sections 1–6: a
clean git merge can still collide semantically (a taken ADR number or case id, shared visual
baselines — regenerate those once with both changes present).

## 8. Verdict

1. **Summary** — what the PR does, one paragraph.
2. **Findings** — per section (§5a names the concept sections checked, or "UI: not touched"): ✅ ok / ⚠️ issue (`file:line`) / 🔧 fixed (commit); §4 carries the
   spec ↔ e2e table (spec section → case id or test level, one-line reason), posted, not just
   claimed.
3. **Blockers** — what must change before merge that you could not fix (missing owner OK,
   design questions).
4. **Merge readiness** — ready / not ready. **Never merge** — that waits for the owner's go-ahead.
   Return the verdict as the final message so the caller sees it.

## 9. Post the verdict

After the last push, post the verdict in English, headed `## PR quality review`:
`gh pr comment <PR> --body-file <file>`. If an earlier verdict from this skill exists, replace it
(`gh pr comment --edit-last`) so the PR carries one up-to-date review. No attribution footer.
