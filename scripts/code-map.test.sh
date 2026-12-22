#!/usr/bin/env bash
# Tests scripts/code-map.sh against the repository and against broken copies of its map.
set -uo pipefail
cd "$(dirname "$0")/.."
map="$(mktemp)"
trap 'rm -f "$map"' EXIT
failed=0
run() { # description want_exit want_output map
  local out got
  out="$(CODE_MAP="$4" scripts/code-map.sh 2>&1)"
  got=$?
  [ "$got" -eq "$2" ] && [[ "$out" == *"$3"* ]] ||
    { printf 'FAIL: %s (exit %s, want %s)\n%s\n' "$1" "$got" "$2" "$out" >&2; failed=1; }
}
run "passes on the repository" 0 "" docs/dev/code-map.md
grep -v '^| `src/app/` ' docs/dev/code-map.md >"$map"
run "fails naming a src directory without a row" 1 $'FAIL src/app/ has no row\n  fix: ' "$map"
sed 's#`scripts/docs-duty.sh`#`scripts/no-such-file.sh`#' docs/dev/code-map.md >"$map"
run "fails naming a path that does not exist" 1 $'FAIL scripts/no-such-file.sh does not exist\n  fix: ' "$map"
exit "$failed"
