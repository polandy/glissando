#!/usr/bin/env bash
# A manual run of the release workflow deploys Pages and nothing else
# (docs/dev/app/INSTALLING_AND_OFFLINE.md).
set -uo pipefail
cd "$(dirname "$0")/.."

readonly WORKFLOW=.github/workflows/release-please.yml

job() { # name: the job's lines, comments left out
  awk -v name="  $1:" '
    /^jobs:/ { in_jobs = 1; next }
    in_jobs && /^  [A-Za-z0-9_-]+:/ { inside = ($0 == name) }
    inside && !/^ *#/
  ' "$WORKFLOW"
}

fail() {
  echo "release-pages: $1" >&2
  exit 1
}

grep -qE '^  workflow_dispatch:' "$WORKFLOW" || fail "$WORKFLOW has no manual run"
jobs="$(awk '/^jobs:/ { in_jobs = 1; next } in_jobs && /^  [A-Za-z0-9_-]+:/' "$WORKFLOW" | tr -d ' :' | xargs)"
[ "$jobs" = "release-please image pages" ] ||
  fail "jobs are '$jobs': say here whether a manual run may reach the new one"
job release-please | grep -qF "if: github.event_name == 'push'" ||
  fail "job release-please also runs on a manual run"
# A skipped release-please skips image too, unless a status function overrides that.
job image | grep -qE '^    needs: release-please$' || fail "job image must need release-please"
! job image | grep -qE '(always|cancelled|failure)\(\)' ||
  fail "job image overrides the skip of release-please"
job pages | grep -qF "github.event_name == 'workflow_dispatch'" ||
  fail "job pages does not run on a manual run"
