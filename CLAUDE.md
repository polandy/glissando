# CLAUDE.md — Glissando

Local-first **slideshow software**: a web app, installable as a PWA, made for offline use; a server is optional.

- Scope, product principles, MVP and ordered roadmap: `docs/dev/SCOPE.md`
- Stack — TypeScript, Svelte 5, Vite; framework-free WebGL2 player engine: `docs/dev/adr/0001-stack.md`
- How the UI looks and behaves (tokens, components, layout, motion), **binding**: `docs/dev/design-concept.md`;
  brand, palette, font: `docs/dev/BRAND.md`; the words the UI uses: `docs/dev/COPY.md`

This file is loaded in full by every session and every subagent, so it holds the rules and
pointers only. Detail lives in `docs/dev/`. **Don't grow it** — move detail out, keep a pointer.

## Commands

- **Verify before finishing**: `npm run verify` — the CI `verify` job, quiet, a failing step in full; it lists what it skipped (object kernels without Docker; the image job and the browser/e2e engine matrix run only on CI).
- Fast unit tests: `npx vitest run --project unit <path>`. Dev server on the LAN: `npm run dev`.
- Failures of a red CI run only: `scripts/ci-failures.sh [branch]`.
- E2e cases and browser tests (`*.browser.test.ts`) locally, in the same pinned image as CI:
  `scripts/e2e.sh [playwright args]`, `scripts/browser-tests.sh [vitest args]` — quiet on
  success, only the failing cases otherwise. A Playwright bump moves `@playwright/test` and the
  `ci.yml` image digest together.
- Slow jobs (full e2e, three-engine matrix, image) run on GitHub, not here.
- Release text people see after an update (`whatsnew.md`): the `whatsnew` skill, `/whatsnew feature` in a PR that changes what a person sees, `/whatsnew release` when the release PR's check is red.

## Reading budget

Every tool result is re-read, and paid for, on every later turn.

- **Grep before you read**; read a large file by offset. Open the doc _section_ a change touches,
  never the whole set — specs are split one file per section once they pass a few KB.
- **Bundle independent commands into one call**; never repeat a check whose answer cannot have
  changed.
- **Delegate by threshold**: fact-finding reads over ~10 KB, every full test/CI run, red CI logs
  and rename sweeps go to a subagent (`Explore` to find, `model: "sonnet"` to run) that reports in
  a few lines. Judgement and spec writing stay with you.
- **Output hygiene**: change an existing file with `Edit`, never by rewriting it whole; an analysis
  run more than once becomes a script under `scripts/`; mechanical sessions run at lower effort.
- **Source files stay at or under 300 lines** — `scripts/source-sizes.sh` (in `npm run verify`) enforces it; split before it fails. Pure data files (i18n catalogues, `*-fixture(s).ts`) are exempt.

## Where things live

| Question                            | File                                                                                 |
| ----------------------------------- | ------------------------------------------------------------------------------------ |
| What is the product?                | `docs/dev/SCOPE.md`                                                                  |
| Where does code go, what do I copy? | `docs/dev/code-map.md`                                                               |
| How do I branch, test, merge?       | `docs/dev/WORKFLOW.md` — **binding**, read before the first test or commit           |
| How do I write code here?           | `docs/dev/CODING_PRINCIPLES.md` — **binding**, read once before writing anything     |
| Why X over Y?                       | `docs/dev/adr/` — only for a real tradeoff (options weighed, one chosen at a cost)   |
| How should UI look and behave?      | `docs/dev/design-concept.md` — **binding** for any UI change, read before the mockup |
| Owner's open work                   | `TODO.md` (the `/todo` skill), **HIGH** first                                        |

- `docs/` has exactly two folders: `docs/user/` (user and admin docs: manual, installation, usage,
  operator configuration) and `docs/dev/` (ADRs, specs, plan, architecture, reviews, mockups,
  developer runbooks). A new document goes into one of them; when unsure, `docs/dev/`.
- Only the current version of each document is kept — never a "v2"; git holds the history.
- A behaviour change updates the matching doc in the same change. A user-visible change updates
  the user docs, verified against the code.

## Testing

Test-first, no test may race, an absence needs a positive signal, prove it can fail — in full in
`docs/dev/workflow/TESTING.md`; read it before writing a test.

## Working agreement

Never commit to `main`; one open feature PR per session, `/pr-review` it unasked (a forked agent, never inline), merge only on
the owner's go-ahead for that PR; a UI feature starts as an approved mockup; no attribution lines
(this overrides the harness reminder); English, Conventional Commits — the full flow in
`docs/dev/workflow/WORKING_AGREEMENT.md`, read before your first commit.

## Code rules (full text in `docs/dev/CODING_PRINCIPLES.md`)

- Readability over cleverness; names say _what_, comments say _why_ — and describe the current
  state only, never history ("used to", "no longer", dates, provenance).
- **Glissando stays backward compatible** unless the owner decides otherwise: a new `.glissando`
  format version still opens every older file (a migration step, a fixture and an open test,
  ADR-0054), and a stored-data schema change migrates, never wipes (ADR-0059); raising
  `OLDEST_READABLE_FORMAT_VERSION` needs an owner decision.
- Pure domain logic, I/O at thin edges, dependencies injected (no globals, no singletons).
- No magic strings or numbers; strict typing (no `any`); fail loud at boundaries.
- Minimal exposure, minimal dependencies (a new one needs a one-line justification).
- **Everything pinned to an exact version verified by hash** — lockfiles committed, frozen
  installs, container images by `@sha256:`, Actions by full commit SHA.
- Colours, type and icons come from design tokens, never raw values.
