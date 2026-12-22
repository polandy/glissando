#!/usr/bin/env bash
# Tests scripts/test-first.sh against throwaway repositories.
set -uo pipefail
cd "$(dirname "$0")/.."
script="$PWD/scripts/test-first.sh"
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
failed=0

new_repo() { # leaves the shell in a repository whose tag `base` is the range start
  cd "$(mktemp -d -p "$tmp")" || exit 2
  git init -q -b main
  git config user.name test
  git config user.email test@example.invalid
  git config commit.gpgsign false
  commit 'chore: start' README.md
  git tag base
}
commit() { # message file...
  local message="$1" file
  shift
  for file in "$@"; do
    mkdir -p "$(dirname "$file")"
    echo "$message" >>"$file"
  done
  git add -A
  git commit -q --allow-empty -m "$message"
}
check() { # description want-exit want-output [base]
  local out got
  out="$("$script" "${4-base}" 2>&1)"
  got=$?
  [ "$got" -eq "$2" ] && [ "$out" = "$3" ] && return 0
  printf 'FAIL: %s (exit %s, want %s)\n  got:  %s\n  want: %s\n' "$1" "$got" "$2" "$out" "$3" >&2
  failed=1
}
fix="  fix: put the failing test in its own commit before it (git rebase, then git push --force-with-lease), or add 'Test-First: none (<reason>)' to a commit message for a pure refactor"
violation() { # revision
  printf 'FAIL %s changes production code before any test-only commit\n%s' "$(git log -1 --format='%h %s' "$1")" "$fix"
}
usage() { # base
  printf "test-first: usage: scripts/test-first.sh <base>; cannot resolve '%s'" "$1"
}

new_repo
commit 'test: a' src/a.test.ts
commit 'fix: a' src/a.ts
check "a test commit, then the fix, passes" 0 ''

new_repo
commit 'fix: a' src/a.ts
commit 'test: a' src/a.test.ts
check "a fix before its test fails and names the fix" 1 "$(violation HEAD~1)"

new_repo
commit 'fix: a' src/a.ts src/a.test.ts
check "test and fix in one commit fail" 1 "$(violation HEAD)"

for file in src/a.browser.test.ts scripts/a.test.sh tests/e2e/a.spec.ts src/testing/a.ts \
  src/a-fixture.ts src/a-fixtures.ts src/a-harness.ts src/a-harness-cards.ts src/a-rig.ts \
  server/repository-contract.ts server/repository-contract-music.ts; do
  new_repo
  commit 'test: a' "$file"
  commit 'fix: a' server/a.ts
  check "$file counts as a test" 0 ''
done

for file in src/a.ts server/a.ts eslint-rules/a.js src/a-origin.ts src/a-rigging.ts src/harness/a.ts; do
  new_repo
  commit 'fix: a' "$file"
  check "$file counts as production" 1 "$(violation HEAD)"
done

new_repo
commit 'test: a' src/a.test.ts src/a.ts
commit 'fix: a' src/a.ts
check "a mixed commit is not a test commit" 1 "$(violation HEAD~1)"

new_repo
commit 'docs: a' docs/a.md scripts/a.sh vite.config.ts
check "a range without production code passes" 0 ''

new_repo
commit 'ci: a' src/a.ts
commit 'docs(x): b' src/a.ts
commit 'build!: c' src/a.ts
commit 'chore(deps-dev): d' src/a.ts
check "a range of exempt commit types passes" 0 ''

new_repo
commit 'ci: a' src/a.ts
commit 'chore: b' src/a.ts
check "one commit of another type ends the exemption" 1 "$(violation HEAD~1)"

new_repo
commit $'refactor: a\n\nTest-First: none (pure rename)' src/a.ts
check "the trailer with a reason passes" 0 ''

new_repo
commit $'refactor: a\n\nTest-First: none (   )' src/a.ts
check "the trailer with an empty reason fails" 1 "$(violation HEAD)"

new_repo
git checkout -q -b feature
commit 'test: a' src/a.test.ts
git checkout -q main
commit 'fix: elsewhere' src/b.ts
git checkout -q feature
git merge -q --no-ff -m 'merge main' main
commit 'fix: a' src/a.ts
check "a merge of the base between test and fix passes" 0 '' main

new_repo
commit 'chore: add a' src/a.ts
git tag -f base >/dev/null
git rm -q src/a.ts
git commit -q -m 'fix: drop a'
check "a deletion counts as a production change" 1 "$(violation HEAD)"

new_repo
check "an empty range passes" 0 ''
check "an unknown base is a usage error" 2 "$(usage nope)" nope
check "a missing base is a usage error" 2 "$(usage '')" ''

exit "$failed"
