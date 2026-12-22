#!/usr/bin/env bash
# Fails a branch whose first production change has no test-only commit before it.
# Usage: test-first.sh <base-ref>, run inside the repository to check.
set -uo pipefail

base="${1:-}"
if [ -z "$base" ] || ! git rev-parse --verify --quiet "$base^{commit}" >/dev/null; then
  echo "test-first: usage: scripts/test-first.sh <base>; cannot resolve '$base'" >&2
  exit 2
fi

is_test() { # fixtures, harnesses, rigs and the repository contracts are test code too
  [[ "$1" == *.test.ts || "$1" =~ -(harness(-cards)?|rig)\.ts$ || "$1" == *.test.sh || "$1" =~ (^|/)(e2e|testing)/ || "$1" =~ -fixtures?\.ts$ || "$1" =~ ^server/repository-contract[^/]*\.ts$ ]]
}
is_production() { [[ "$1" =~ ^(src|server|eslint-rules)/ ]]; } # asked after is_test
exempt_subject='^((docs|ci|build)(\([^)]*\))?!?: |chore\(deps[^)]*\)!?: )'
exempt_trailer='^Test-First: none \(.*[^ ].*\)$'

commits="$(git log --reverse --no-merges --format=%H "$base..HEAD")" || exit 2
[ -z "$commits" ] && exit 0
messages="$(git log --format=%B "$base..HEAD")" || exit 2
grep -Eq "$exempt_trailer" <<<"$messages" && exit 0

tested=0
all_exempt=1
offender=""
for sha in $commits; do
  [[ "$(git log -1 --format=%s "$sha")" =~ $exempt_subject ]] || all_exempt=0
  files="$(git -c core.quotePath=false show --no-renames --name-only --format= "$sha")" || exit 2
  has_test=0
  has_production=0
  while IFS= read -r file; do
    if is_test "$file"; then
      has_test=1
    elif is_production "$file"; then
      has_production=1
    fi
  done <<<"$files"
  if [ "$has_production" -eq 1 ]; then
    [ "$tested" -eq 0 ] && [ -z "$offender" ] && offender="$sha"
  elif [ "$has_test" -eq 1 ]; then
    tested=1
  fi
done

[ -z "$offender" ] || [ "$all_exempt" -eq 1 ] && exit 0
git log -1 --format='FAIL %h %s changes production code before any test-only commit' "$offender"
echo "  fix: put the failing test in its own commit before it (git rebase, then git push --force-with-lease), or add 'Test-First: none (<reason>)' to a commit message for a pure refactor"
exit 1
