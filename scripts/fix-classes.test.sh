#!/usr/bin/env bash
# Tests scripts/fix-classes.sh: the message check and the class count over a date range.
set -uo pipefail
cd "$(dirname "$0")/.."
script=scripts/fix-classes.sh
failed=0
expect() { # description expected-exit command...
  local what="$1" want="$2"
  shift 2
  "$@" >/dev/null 2>&1
  local got=$?
  [ "$got" -eq "$want" ] || { echo "FAIL: $what (exit $got, want $want)" >&2; failed=1; }
}
check() { printf '%s\n\n%s\n' "$1" "$2" | "$script" check; }

expect "fix with a class passes" 0 check "fix(ui): x" "Body.

Fix-Class: layout"
expect "fix without a trailer fails" 1 check "fix(ui): x" "Body."
expect "fix with an unknown class fails" 1 check "fix: x" "Fix-Class: banana"
expect "feat needs no trailer" 0 check "feat: x" "Body."
expect "chore needs no trailer" 0 check "chore(process): x" ""

repo="$(mktemp -d)"
trap 'rm -rf "$repo"' EXIT
git -C "$repo" init -q
commit() { # date message
  GIT_AUTHOR_DATE="$1" GIT_COMMITTER_DATE="$1" git -C "$repo" -c user.name=t -c user.email=t@t \
    commit -q --allow-empty -m "$2"
}
commit 2026-01-01T12:00:00 $'fix: a\n\nFix-Class: layout'
commit 2026-01-02T12:00:00 $'fix: b\n\nFix-Class: layout'
commit 2026-01-03T12:00:00 $'fix: c\n\nFix-Class: stale-state'
commit 2026-01-04T12:00:00 'fix: d'
commit 2026-01-05T12:00:00 'feat: e'
commit 2026-02-01T12:00:00 $'fix: f\n\nFix-Class: other'
commit 2026-02-28T23:59:59 $'fix: i\n\nFix-Class: engine-difference'
# whole-day boundaries, independent of the time of day the count runs
commit 2026-03-01T00:00:01 $'fix: g\n\nFix-Class: missed-mapping'
commit 2026-03-31T23:59:59 $'fix: h\n\nFix-Class: missed-mapping'
commit 2026-04-01T00:00:01 $'fix: j\n\nFix-Class: engine-difference'

out="$(cd "$repo" && "$OLDPWD/$script" count --since 2026-01-01 --until 2026-01-31)"
grep -qx 'layout 2' <<<"$out" || { echo "FAIL: layout count: $out" >&2; failed=1; }
grep -qx 'stale-state 1' <<<"$out" || { echo "FAIL: stale-state count: $out" >&2; failed=1; }
grep -qx 'unclassified 1' <<<"$out" || { echo "FAIL: unclassified count: $out" >&2; failed=1; }
grep -q '^other' <<<"$out" && { echo "FAIL: other outside range: $out" >&2; failed=1; }
out="$(cd "$repo" && "$OLDPWD/$script" count --since 2026-03-01 --until 2026-03-31)"
grep -qx 'missed-mapping 2' <<<"$out" || { echo "FAIL: boundary days: $out" >&2; failed=1; }
grep -q 'engine-difference' <<<"$out" && { echo "FAIL: day outside boundary: $out" >&2; failed=1; }
exit "$failed"
