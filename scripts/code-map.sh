#!/usr/bin/env bash
# Fails when docs/dev/code-map.md misses a directory or names a path that does not exist.
set -uo pipefail
cd "$(dirname "$0")/.."

map="${CODE_MAP:-docs/dev/code-map.md}"
listed=(server server/tv e2e e2e/support eslint-rules scripts wasm deploy build)
failed=0

fail() { # path problem fix
  printf 'FAIL %s %s\n  fix: %s\n' "$1" "$2" "$3"
  failed=1
}

# Table rows only: the path column of "Where code goes", both file columns of "Copy from".
rows="$(awk -F'|' '
  /^## / { section = $0 }
  /^\| *`/ && section == "## Where code goes" { print "dir", $2 }
  /^\|/ && section == "## Copy from" { print "file", $3; print "file", $4 }
' "$map" | grep '`' | tr -d '`')"

while read -r dir; do
  grep -qE "^dir +$dir/ *$" <<<"$rows" ||
    fail "$dir/" "has no row" "add a row for \`$dir/\` to \"Where code goes\" in $map"
done < <(find src -mindepth 1 -maxdepth 1 -type d ! -empty | sort; printf '%s\n' "${listed[@]}")

while read -r _ path; do
  [ -e "$path" ] || fail "$path" "does not exist" "correct or remove \`$path\` in $map"
done <<<"$rows"

exit "$failed"
