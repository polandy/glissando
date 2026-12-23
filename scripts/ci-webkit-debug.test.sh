#!/usr/bin/env bash
# Tests that CI's Vitest browser step logs what tells a crashed WebKit page from a closed one.
set -uo pipefail
cd "$(dirname "$0")/.."

readonly workflow=.github/workflows/ci.yml
step="$(awk '/^      - / { inside = /matrix\.suite == .vitest./ } inside' "$workflow")"
debug="$(grep -E '^ +DEBUG:' <<<"$step")"

failed=0
for wanted in "matrix.engine == 'webkit'" pw:browser vitest:browser:playwright; do
  if [[ "$debug" != *"$wanted"* ]]; then
    echo "FAIL $workflow: the Vitest step's DEBUG lacks $wanted"
    echo "  fix: set DEBUG on that step as docs/dev/WORKFLOW.md (Testing) describes"
    failed=1
  fi
done
exit "$failed"
