---
name: whatsnew
description: Write the release text people see in the app after an update (whatsnew.md). Use in a PR that changes what a person sees or can do ("/whatsnew feature"), and when the release PR's whatsnew check is red or the owner asks for the text of a release ("/whatsnew release").
argument-hint: feature | release
---

# What's new

glissando shows each person once, after an update, what is new in that release. The text is
`whatsnew.md` at the repo root; it ships inside the release. You write it for the people who use the
app, in German and English. Format and rules: `docs/dev/app/WHATSNEW.md`. The check is
`scripts/whatsnew-check.sh` (part of `npm run verify`).

## Facts you read first

1. The released version: `.release-please-manifest.json`.
2. The pending version: one patch step above the released version (0.1.25 to 0.1.26), or one minor
   step (0.1.25 to 0.2.0) when a change since the release is breaking (`!` or `BREAKING CHANGE`;
   release-please's `bump-minor-pre-major`).
3. The pending section: the `## <pending version>` section of `whatsnew.md`, if there is one.
4. The app's own words: `src/app/i18n/catalogue-de.ts` and `catalogue-en.ts`. Every screen, sheet and
   button you name is named exactly as there, in each language. The glossary is `docs/dev/COPY.md`.

## Mode: feature

You are in a branch with a change. Decide first whether a person notices it.

- Yes: they can do something they could not do before, something moved, or something they do often
  became shorter. Write or rewrite a point.
- No: internals, tests, CI, refactors, performance nobody feels, a fix for something that never reached
  a release, server upkeep. Write nothing. Say in the PR description: `Whats-New: none (<reason>)`.
- A fix: only when people met the fault and will meet the difference. Most fixes get no point.

Then:

1. If there is no pending section, add one on top, with a `### de` and a `### en` block.
2. Read the points that are already there. Your change may belong into one of them: a second step of
   the same feature extends the existing point, it does not get its own.
3. Write your point in both languages (rules below).
4. More than 5 points: fold the two closest together, in both languages, and keep what a person can do
   in each. Never drop another PR's point to make room; fold it.
5. Never change a section at or below the released version. A mistake there is corrected by a point in
   the pending section, and only if people would otherwise be misled.
6. Run `bash scripts/whatsnew-check.sh --base origin/main`. Green before you push.

## Mode: release

The release PR is open and its whatsnew check is red, or the owner asked for the text.

1. Read the release PR: `gh pr list --head release-please--branches--main--components--glissando
--json number,title`, then its changelog section (`gh pr view <number> --json body -q .body`). The title
   names the version that will be released.
2. Work in a fresh branch from `origin/main`, never on the release branch (release-please force-pushes
   it and your commit would be lost).
3. Make the pending section's heading the version from the release PR title.
4. Go through the changelog section entry by entry and sort each into: already covered by a point,
   needs a point, nothing a person notices. Read the merged PR (`gh pr view <number>`) when the entry
   alone does not tell you what a person sees.
5. Write the section as a whole: at most 5 points, the one most people will meet first. Group by what
   a person does, not by the scopes of the commits.
6. Nothing a person notices in the whole release: the section is the one line
   `nothing visible: <reason>`. The app then shows nothing for this version.
7. Delete sections from the bottom until 20 are left.
8. `bash scripts/whatsnew-check.sh --base origin/main`, then `npm run verify`. Open a PR titled
   `docs(whatsnew): the release text of <version>`. Its description lists, per changelog entry, where
   it went (point N, or "not visible: reason"), so the reviewer can check your sorting.
9. Report the PR. Once it is merged, run the release PR's CI again: `gh pr close <number>`, then
   `gh pr reopen <number>`. release-please leaves the release PR as it is for a `docs:` commit, and
   CI runs on `reopened` against the release PR merged with main, which now holds the text. Change
   nothing else on the release PR.

## How a point is written

One line, the place in backticks at its end:

    - **<what you can do now>.** <one sentence>. `<where>`

- The bold part is a thing a person can do or see, in their words, at most 6 words. Not the name of a
  component, not a verb in the past ("added", "improved", "fixed").
- The sentence says how, or what changed for them. One sentence, at most 160 characters with the bold
  part. Address the reader as the app does (German: "du").
- The place is the way there in the app's labels, joined by `>`: `Diashow > Stimmung`. A thing
  without a single place: `überall`, in English `everywhere`.
- Each language is written on its own. Do not translate word by word; say it the way the app speaks in
  that language. Both blocks have the same points in the same order.
- No version numbers, issue numbers, links, names of files, libraries or people, no "we".
- No promise about what comes later. No apology for what was broken.
- Read each point as someone who has never seen the PR: would they know what to tap? If not, rewrite.

## What you never do

- Never write a text for a version that is already released.
- Never fetch text from anywhere at run time, and never put a URL into the file.
- Never weaken `scripts/whatsnew-check.sh` to get a text through; shorten the text.
