# Development

## Run it

Needs the Node version range in `engines` of `package.json`.

```sh
npm ci            # frozen install
npm run dev       # dev server on the LAN
npm run build     # static app in dist/
npm run verify    # the CI verify job; parallel steps, unit tests last and alone; prints what it skipped
```

Fast unit tests: `npx vitest run --project unit <path>`. Browser tests and e2e run in the same
pinned image as CI: `scripts/browser-tests.sh`, `scripts/e2e.sh`.

## Dependency and security upkeep

Dependabot opens weekly update PRs for npm, GitHub Actions, the Rust crates of
`wasm/object-kernels` and the base images in `deploy/Dockerfile`. A patch or minor update
auto-merges once the required checks on `main` are green (`dependabot-auto-merge.yml`; it needs
branch protection with the `CI gate` check required (the one job of `ci.yml` that runs on every PR and fails when any other job failed or was cancelled; a skipped job passes), else GitHub refuses `--auto`); a major update stays open
and becomes its own task. `engines.node` in `package.json` is a range; minor and patch
Node bumps stay inside it, and a new Node major is bumped by hand: `engines.node`, `.node-version`
and both `node` stages of the Dockerfile together (`build/node-version.test.ts` checks them).
The `security-scan` workflow
runs weekly (and on demand): `npm audit` and a Trivy filesystem scan. `npm audit` fails the run on a
moderate or worse finding (the accepted low one stays below the bar), Trivy on a high or critical
one. The scan is scheduled, so it gates no PR. Dependabot groups every ecosystem and waits seven
days after a release before proposing it.

`scripts/workflow-lint.sh` (a `verify` step, needs Docker) lints `.github/workflows` with
actionlint and zizmor from digest-pinned images; a new workflow passes both and pins its
Actions by commit SHA (`scripts/pins.sh`).

## CI runs and their groups

`ci.yml` groups a `pull_request` run by the pull request's number and a push by its ref. A new
run cancels the running one of the same pull request; it never cancels a run of `main`. The ref
does not tell them apart: an edit of a merged pull request runs with the ref of `main`. Pushes to
`main` share one group: a running run finishes, and a newer push replaces one still waiting.

An edit of a closed pull request runs the same jobs as one of an open pull request. `CI gate` must
not be skipped for it: GitHub counts a skipped check as passed, and that pass would also hold for
an open pull request with the same head commit. `scripts/ci-concurrency.test.sh` (a `verify` step) checks the group and that only
`pull_request` runs cancel.

## What a push to main runs

A push to `main` runs `changes`, `verify` and `CI gate` of the `CI` workflow, and skips `image`,
`object-kernels` and the browser jobs only when `scripts/ci-tree-reuse.sh` proves all of this:

- exactly one merged pull request into `main` has the pushed commit as its merge commit;
- that commit and the pull request head have the same git tree;
- the pull request head contains the commit's parent: the run tests the head merged with the base,
  which is that tree only then;
- the newest `ci.yml` run of the `pull_request` event on that head completed with success;
- every job of that run, all received in one page, ended with success; a skipped job is not proven.

Anything unproven, an API error or a pending run included, is a full run; the script does not
wait or retry. A direct push has no pull request, and a documentation-only pull request skipped
jobs on its head, so both lead to a full run. `verify` always runs: it keeps one real check on
every `main` commit and refreshes the npm download cache that the `verify` job of later pull
requests reads.
`release-please.yml` is its own workflow and does not depend on any of this.

## Build the server image

```sh
deploy/build-image.sh -t glissando:dev
docker run --rm -p 8080:8080 glissando:dev
```

The image is Caddy serving the built app plus the optional Immich proxy and library server
(`deploy/`, `server/`). Releases are cut by release-please: merging its PR publishes
`ghcr.io/polandy/glissando:<version>` and the GitHub Pages site. The release PR needs CI
to run: see `docs/dev/RELEASE_APP.md`.

Sample music (`docs/dev/library/SAMPLE_MUSIC.md`) is on by default; `build-image.sh` forwards
extra `docker build` flags, so turn it off or point it at a mirror with:

```sh
deploy/build-image.sh -t glissando:dev --build-arg GLISSANDO_SAMPLE_MUSIC=off
deploy/build-image.sh -t glissando:dev --build-arg GLISSANDO_SAMPLE_MUSIC_URL=https://example.test/music/
```

## Regenerate the bundled place names

`public/places/cities15000.tsv` (trip chapters' offline place lookup, ADR-0043) is generated,
committed output, never hand-edited:

```sh
scripts/places/build.sh
```

It downloads GeoNames' `cities15000` dump, checks it against a hash recorded in the script, and
writes the reduced TSV; a changed dump fails the build with how to review and update that hash.

## Map

| Where       | What                                                    |
| ----------- | ------------------------------------------------------- |
| `src/`      | the app (Svelte 5) and the framework-free WebGL2 player |
| `server/`   | optional library, share and TV server                   |
| `deploy/`   | Dockerfile, Caddy config, image tests                   |
| `e2e/`      | end-to-end cases                                        |
| `docs/dev/` | scope, specs, ADRs, brand                               |

Before contributing read [`docs/dev/WORKFLOW.md`](WORKFLOW.md) (branching, tests,
review) and [`docs/dev/CODING_PRINCIPLES.md`](CODING_PRINCIPLES.md).
