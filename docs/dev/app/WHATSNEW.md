# What's new

A section of [APP.md](../APP.md). After an update each person sees once what is new in the release.
The text is `whatsnew.md` at the repo root; it is written with the `whatsnew` skill
(`.claude/skills/whatsnew/SKILL.md`) and checked by `scripts/whatsnew-check.sh`. This section
specifies the file, its reader, the check and the decision of what to show; the notice and the full
list are in [WHATSNEW_SCREEN.md](WHATSNEW_SCREEN.md).

Code, in `src/app/whatsnew/`: `whatsnew-file.ts` (the reader, used by the app and the check
alike), `whats-new-to-show.ts` (what to show), `whatsnew-rules.ts` (the check's rules) and
`whatsnew-check-cli.ts` (its command line, which `scripts/whatsnew-check.sh` runs with plain Node;
its imports name the `.ts` file for that reason). The app never imports the last two.

## The file

```markdown
# What's new

languages: de, en
since: 0.1.26

## 0.1.27

### de

- **Bilddauer an einem Ort.** Wie lange ein Bild steht, stellst du im Blatt Stimmung ein. `Diashow > Stimmung`

### en

- **Picture length in one place.** Set how long a picture stays in the Mood sheet. `Slideshow > Mood`

## 0.1.26

nothing visible: server clean-up only
```

- The title `# What's new`, then the header: `languages:` (two-letter codes, the app's default
  first, each once) and `since:` (the first version the rules apply to). Nothing else in the header.
- One section per released version, `## <x.y.z>`, newest first, each version once. At most one
  section stands above the released version: the pending one, the next release. release-please cuts
  the patch step, or the minor step for a breaking change (`bump-minor-pre-major`).
- A section holds one `### <lang>` block per header language, in the header's order, each with the
  same 1 to 5 points; or the single line `nothing visible: <reason>`, once, with a reason and nothing
  beside it. That line marks a release without visible news.
- A point is one line: ``- **<what you can do now>** <one sentence> `<place>` ``. The bold part and the
  sentence together, joined by one space, have at most 160 characters (an umlaut counts as one). The
  place is the app's own labels joined by `>` with one space on each side, no label empty, or
  `everywhere` (`überall`). No URL, no link, no issue number (`#634`), no other Markdown (`*`, `_`,
  backticks, `<`, `>`) in the bold part, the sentence or a label of the place.
- Blank lines anywhere are ignored, so Prettier's formatting of the file stays valid.
- Markdown, not JSON: the text is reviewed as prose in the PR. The version is a plain heading, never
  stamped by release-please, which would restamp it on the next release without news.
- The file keeps the 20 newest sections; the `release` mode of the skill trims from the bottom. A
  released feature reverted later keeps its section; the next one says so only if people would miss
  it. A pending point leaves with the revert PR.

## Who writes it

- A PR that changes what a person sees or can do adds or rewrites points in the pending section, in
  both languages (`/whatsnew feature`). A sixth point does not fit: points are folded together. A
  `feat` PR that writes no point says `Whats-New: none (<reason>)` in its description; `/pr-review`
  checks one of the two.
- The release PR needs a text only when its check is red (R4, R3), or when the owner asks for a polish
  (`/whatsnew release`). The text goes to main as a `docs(whatsnew):` PR; never onto the release
  branch, which release-please force-pushes. release-please leaves the release PR unchanged for a
  `docs:` commit (its body stays the same, `always-update` is off), so after that merge the release
  PR is closed and reopened: CI runs on `reopened` against the release PR merged with main, which now
  holds the text.

## The check

`scripts/whatsnew-check.sh [--base <ref>]`, run from the repo root. It reads only the tree:
`whatsnew.md`, `CHANGELOG.md` and `.release-please-manifest.json` (the released version), and with
`--base` the base's `whatsnew.md` and manifest through `git show`. Every failure is a `FAIL <rule>
<version>: …` line with a `fix:` line naming the skill.

- **R1** grammar, everything under "The file" above: the reader's problems, each with its line.
- **R2** sections run newest first; at most one stands above the released version, and it is one
  patch, minor or major step above it.
- **R3** every section at or below the released version names a release `CHANGELOG.md` has.
- **R4** when the changelog's section of the released version lists `### Features` and that version
  is at or after `since`, `whatsnew.md` has a section for it: points or `nothing visible`. The
  release PR is the first tree with that version, so the check is red there. A pending heading one
  step too far for the release (0.1.27 written, 0.1.26 released) fails R4 there too.
- **R5** with `--base`: compared with the merge base of `HEAD` and the base, so a release on the
  base since the branch left it is no deletion. Every section at or below that released version is
  unchanged; a released section may only be deleted together with every older one (trimming from
  the bottom). A released text is frozen; a correction is a new point. A base without `whatsnew.md` passes.
- A release with only fixes or dependency bumps lists no Features: it needs no text, the app shows
  nothing for it.

Where it runs: the `whatsnew` step of `npm run verify` runs `scripts/whatsnew-check.test.sh` and then
the check, so CI's `verify` job runs it on every PR (the release PR included) and on main. R5 needs
the base's history: the step passes `--base origin/main` where that history is present (the local
gate before every push), while CI's shallow checkout runs R1 to R4. The scripts are run through
`bash`, not as executables.

Known gap: a PR left open across a release, its CI not run again, can add a point to a section
released meanwhile. That point is never shown as new.

## What the app shows

`whatsNewToShow({ file, running, seen, language })` decides, purely, from the read file (null when
it could not be read), the running version, the seen version stored on this device (null when none)
and the person's language. Seen is per device and browser, as Glissando has no accounts.

- No seen version, or one that is no version: nothing, and the running version is stored at once —
  also for people who used the app before this feature.
- Seen below running: the sections with seen < version ≤ running that have points, newest first.
  The notice holds the three newest of them with at most three points each; the other versions are
  "Earlier versions", with all their points. The running version is stored when the person closes
  the notice or opens the full list, not when it is drawn.
- A running version without a section, or marked `nothing visible`, shows a skipped version's points
  if one has any; with none to show: nothing, and the seen version still moves to the running one at
  once.
- Seen at or above running (the same version, or a rollback): nothing, the seen version stays. A
  rollback followed by the update again shows nothing a second time.
- Sections above the running version are ignored. A seen version older than every kept section sees
  what the file still has.
- The text is shown in the person's language, or in the file's first language where it lacks theirs.
- A file the reader cannot read, or a running version that is no version: nothing, and the seen
  version stays, so a later build that reads the file still shows its news. It never breaks the page.

Nothing is fetched at run time: the file ships inside the build.
