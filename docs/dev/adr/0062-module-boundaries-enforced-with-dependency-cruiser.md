# ADR-0062: Module boundaries are enforced by dependency-cruiser with a baseline

**Status:** accepted

## Context

The only import rule was ESLint's ban of `src/app/` from the share page. Meanwhile modules
imported each other both ways (compose and library, glissando-file and library, focus and
library, immich and import, import and places, culling and focus, app and server-library, app
and sample-music), and a new cycle could land unnoticed.

## Options weighed

- **More `no-restricted-imports` patterns in ESLint.** No new dependency, but ESLint sees one
  file's imports at a time: it cannot find a cycle and every rule is a hand-written glob.
- **A home-made script over the TypeScript import graph.** No dependency, but cycle detection,
  path resolution and baselining are exactly what a maintained tool already does.
- **dependency-cruiser (chosen).** One dev dependency (pinned exactly, with its transitive
  packages locked by hash); the rules are declarative, cycles are found, and
  `--ignore-known` freezes today's violations so only a new one fails.

## Decision

`.dependency-cruiser.cjs` holds the rules; `scripts/module-boundaries.sh` runs them over
`src/` and `server/` and is a step of `npm run verify`, so CI runs it too.

- `no-circular`: no import cycle between files.
- `domain-not-into-app`: domain modules do not import `src/app/`.
- `engine-not-into-app`: the player, export player and share page do not import `src/app/`.
- `export-player-not-into-ui`: the export player does not import `src/ui-kit/`.

`.dependency-cruiser-known-violations.json` is the baseline: the violations that exist today.
Fixing one and running `scripts/module-boundaries.sh --update-baseline` shrinks it; a rule is
never loosened by growing the baseline without an owner decision.

The two inversions of app and domain are fixed, not baselined: `server-library-memory.ts`
declares the storage slice it needs, and `sample-music-credit.ts` is a plain key literal.
The export player's import of `ui-kit` (`fullscreen`) is baselined: that code is UI-free in
practice but lives in the UI kit.

## Consequences

- A folder pair that imports each other is caught when the imports form a file cycle (the
  baselined ones); a folder-level layering of the other pairs is not yet a rule.
- The baseline is a debt list to pay down, not a place to park new violations.
