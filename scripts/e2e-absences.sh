#!/usr/bin/env bash
# Heuristic: a positive assertion earlier in the case, not proof it concerns the absent element.
# Lists every `toHaveCount(0)` in e2e/ and whether a positive assertion precedes it in its case.
# An absence that passes before the page rendered proves nothing: the case must have asserted
# something present first (docs/dev/workflow/TESTING.md). Exits 1 when an absence has no such signal.
set -euo pipefail
cd "$(dirname "$0")/.."

POSITIVE='toBeVisible|toHaveText|toContainText|toHaveCount[(]([1-9]|[a-zA-Z])|toHaveValue|toBeEnabled|toHaveAttribute|toHaveURL|toBeChecked|toHaveClass|toHaveRole|toBeFocused|toBeAttached'

unguarded=0
total=0
for file in e2e/*.spec.ts; do
  while IFS=: read -r line verdict; do
    total=$((total + 1))
    if [[ "$verdict" == "no-signal" ]]; then
      unguarded=$((unguarded + 1))
      echo "NO SIGNAL $file:$line"
    elif [[ "${VERBOSE:-}" == 1 ]]; then
      echo "ok        $file:$line"
    fi
  done < <(awk -v positive="$POSITIVE" '
    /^[[:space:]]*test(\.[a-z]+)?\(/ { seen = 0 }
    /toHaveCount[(]0[)]/ { print NR ":" (seen ? "signal" : "no-signal") }
    !/toHaveCount[(]0[)]/ && $0 ~ positive { seen = 1 }
  ' "$file")
done
echo "$total absence checks, $unguarded without a positive signal before them"
[[ "$unguarded" -eq 0 ]]
