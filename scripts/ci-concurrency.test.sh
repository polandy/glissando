#!/usr/bin/env bash
# Tests that a pull_request run of CI cannot cancel a run of main, and that a closed one starts no job.
set -uo pipefail
cd "$(dirname "$0")/.."

readonly workflow=.github/workflows/ci.yml
readonly open_only="github.event.pull_request.state != 'closed'"

failed=0
fail() {
  echo "FAIL $workflow: $1"
  echo "  fix: see docs/dev/development.md (CI runs and their groups)"
  failed=1
}

group="$(awk '/^concurrency:/ { inside = 1; next } /^[a-z]/ { inside = 0 } inside && /^  group:/' "$workflow")"
[[ "$group" == *'github.event.pull_request.number || github.ref'* ]] ||
  fail "a pull_request run is not grouped by its number, so it can share the group of main"

# A job is guarded by its own condition, or skipped with `changes` when it needs it and overrides no status.
jobs="$(awk -v guard="$open_only" '
  function report() {
    if (job != "" && !index(cond, guard) && !(needs ~ /^ *needs: changes$/ && cond !~ /always\(\)|cancelled\(\)|failure\(\)/)) print job
  }
  /^jobs:/ { in_jobs = 1; next }
  in_jobs && /^  [A-Za-z0-9_-]+:$/ { report(); job = substr($1, 1, length($1) - 1); cond = needs = "" }
  in_jobs && /^    if:/ { cond = $0 }
  in_jobs && /^    needs:/ { needs = $0 }
  END { report() }
' "$workflow")"
for job in $jobs; do
  fail "job $job also starts for an edit of a closed pull request"
done

exit "$failed"
