# ESLint chain: minimatch override

`npm audit` flags `minimatch` up to 11.0.9 (GHSA-cf2h-pxjq-68xw, GHSA-c859-jr93-m5j4,
GHSA-hqmv-qgp3-jx75, GHSA-3924-r96c-gp9w) via `eslint`, `@eslint/config-array` and
`typescript-eslint`. The first release clear of every advisory is 11.0.10; 11.0.8 would still
carry the low GHSA-3924-r96c-gp9w. eslint and typescript-eslint have no release that depends on
it yet. `package.json` therefore pins it with an exact override:

```json
"overrides": { "minimatch": "11.0.10" }
```

## What changes

- `minimatch` 10.2.6 → 11.0.10 for every consumer in the dev tool chain (dev only, never shipped).
- The lockfile gains `@isaacs/nonrecursive-glob-match` 1.1.0 (a new dependency of minimatch 11) and a newer `brace-expansion` floor.
- minimatch 11 needs Node `20 || >=22`; the repo pins Node 26.9.0.

## Verify

1. `npm ls minimatch` shows 11.0.10 everywhere, each line `deduped` or `overridden`.
2. `npm audit` no longer lists `minimatch`, `eslint` or `typescript-eslint`. The `cross-spawn` finding is a separate chain this override does not touch.
3. `npx eslint . -f json` lists the same files before and after, with zero errors and warnings.
4. `npm run verify` is green.

## Rollback

Remove the `overrides` block from `package.json` and run `npm install`. Drop the override once
eslint and typescript-eslint depend on minimatch 11.0.10 or later themselves.
