#!/usr/bin/env bash
# Tests that no run of CI cancels a running run of main: not a pull_request run, not a newer push.
set -uo pipefail
cd "$(dirname "$0")/.."

readonly workflow=.github/workflows/ci.yml

failed=0
fail() {
  echo "FAIL $workflow: $1"
  echo "  fix: see docs/dev/development.md (CI runs and their groups)"
  failed=1
}

concurrency="$(awk '/^concurrency:/ { inside = 1; next } /^[a-z]/ { inside = 0 } inside' "$workflow")"
has_line() { grep -qxF -- "$1" <<<"$concurrency"; }

# shellcheck disable=SC2016
has_line '  group: ci-${{ github.event.pull_request.number || github.ref }}' ||
  fail "a pull_request run is not grouped by its number, so it can share the group of main"
has_line "  cancel-in-progress: \${{ github.event_name == 'pull_request' }}" ||
  fail "cancel-in-progress is not limited to pull_request, so a push can cancel a run of main"

exit "$failed"
