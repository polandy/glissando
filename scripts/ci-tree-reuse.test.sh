#!/usr/bin/env bash
# Tests scripts/ci-tree-reuse.sh against a fake `gh` that answers from recorded, cut-down answers.
set -uo pipefail
cd "$(dirname "$0")/.."

readonly repo=owner/name
readonly sha=1111111111111111111111111111111111111111
readonly head_sha=2222222222222222222222222222222222222222
readonly other_sha=3333333333333333333333333333333333333333
readonly parent_sha=4444444444444444444444444444444444444444
readonly pulls="repos/$repo/commits/$sha/pulls?per_page=100"
readonly commit="repos/$repo/git/commits/$sha"
readonly head_commit="repos/$repo/git/commits/$head_sha"
readonly compare="repos/$repo/compare/$parent_sha...$head_sha?per_page=1"
readonly runs="repos/$repo/actions/workflows/ci.yml/runs?head_sha=$head_sha&event=pull_request&per_page=100"
readonly jobs="repos/$repo/actions/runs/20/jobs?filter=latest&per_page=100"

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
export ANSWERS="$tmp/answers"
mkdir "$tmp/bin" "$ANSWERS"
cat >"$tmp/bin/gh" <<'FAKE'
#!/usr/bin/env bash
file="$ANSWERS/${2//[^a-zA-Z0-9]/_}"
if [ "$1" != api ] || [ ! -f "$file" ]; then
  echo "fake gh: no answer for: $*" >&2
  exit 1
fi
cat "$file"
FAKE
chmod +x "$tmp/bin/gh"
PATH="$tmp/bin:$PATH"

answer() { printf '%s' "$2" >"$ANSWERS/${1//[^a-zA-Z0-9]/_}"; } # path json
unanswered() { rm "$ANSWERS/${1//[^a-zA-Z0-9]/_}"; }          # path

pull() { # merge-commit base [merged-at-json]
  printf '{"merged_at":%s,"merge_commit_sha":"%s","base":{"ref":"%s"},"head":{"sha":"%s"}}' \
    "${3:-\"2026-01-01T00:00:00Z\"}" "$1" "$2" "$head_sha"
}
ci_run() { # id status conclusion-json [head] [event]
  printf '{"id":%s,"head_sha":"%s","event":"%s","status":"%s","conclusion":%s}' \
    "$1" "${4:-$head_sha}" "${5:-pull_request}" "$2" "$3"
}
job() { printf '{"name":"%s","conclusion":"%s"}' "$1" "$2"; } # name conclusion
job_list() { # total job...
  local total="$1" IFS=,
  shift
  printf '{"total_count":%s,"jobs":[%s]}' "$total" "$*"
}

reusable() {
  answer "$pulls" "[$(pull "$sha" main)]"
  answer "$commit" "{\"tree\":{\"sha\":\"aaaa\"},\"parents\":[{\"sha\":\"$parent_sha\"}]}"
  answer "$head_commit" '{"tree":{"sha":"aaaa"}}'
  answer "$compare" '{"status":"ahead"}'
  answer "$runs" "{\"workflow_runs\":[$(ci_run 20 completed '"success"')]}"
  answer "$jobs" "$(job_list 2 "$(job verify success)" "$(job image success)")"
}

failed=0
fail() { echo "FAIL: $*" >&2; failed=1; }
expect() { # name exit fragment [argument...]; arguments default to the repo and the commit
  local name="$1" want="$2" fragment="$3" got
  shift 3
  [ "$#" -gt 0 ] || set -- "$repo" "$sha"
  scripts/ci-tree-reuse.sh "$@" >"$tmp/stdout" 2>"$tmp/stderr"
  got=$?
  [ "$got" -eq "$want" ] || fail "$name (exit $got, want $want)"
  grep -qF -- "$fragment" "$tmp/stderr" || fail "$name (no '$fragment' in: $(cat "$tmp/stderr"))"
  [ "$(wc -l <"$tmp/stderr")" -eq 1 ] || fail "$name (message is not one line: $(cat "$tmp/stderr"))"
  [ ! -s "$tmp/stdout" ] || fail "$name (stdout: $(cat "$tmp/stdout"))"
}

reusable
expect "same tree and a green run: reuse" 0 "reuse: run 20"
expect "stdout stays empty, for a reuse" 0 "reuse:"

reusable
answer "$pulls" "[$(pull "$sha" main null),$(pull "$sha" main)]"
expect "an open pull request beside the merged one: reuse" 0 "reuse: run 20"

reusable
answer "$runs" "{\"workflow_runs\":[$(ci_run 20 completed '"failure"')]}"
expect "same tree and a red run: full" 1 "run 20 is completed/failure"
expect "stdout stays empty, for a full run" 1 "full run:"

reusable
answer "$runs" "{\"workflow_runs\":[$(ci_run 20 in_progress null)]}"
expect "same tree and a pending run: full" 1 "run 20 is in_progress/null"

reusable
answer "$runs" "{\"workflow_runs\":[$(ci_run 10 completed '"success"'),$(ci_run 20 completed '"failure"')]}"
expect "the newest run is red, an older one green: full" 1 "run 20 is completed/failure"

reusable
answer "$runs" "{\"workflow_runs\":[$(ci_run 10 completed '"failure"'),$(ci_run 20 completed '"success"')]}"
expect "the newest run is green, an older one red: reuse" 0 "reuse: run 20"

reusable
answer "$runs" "{\"workflow_runs\":[$(ci_run 20 completed '"success"'),$(ci_run 30 completed '"failure"' "$other_sha"),$(ci_run 40 completed '"failure"' "$head_sha" push)]}"
expect "a newer run of another head or event does not count: reuse" 0 "reuse: run 20"

reusable
answer "$jobs" "$(job_list 2 "$(job verify success)" "$(job image skipped)")"
expect "a green run with a skipped job: full" 1 "job image is skipped"

reusable
answer "$head_commit" '{"tree":{"sha":"bbbb"}}'
expect "different tree: full" 1 "tree differs"

reusable
answer "$compare" '{"status":"identical"}'
expect "the head is the parent itself: reuse" 0 "reuse: run 20"

for status in diverged behind; do
  reusable
  answer "$compare" "{\"status\":\"$status\"}"
  expect "the head lacks the parent of the commit: full ($status)" 1 "does not contain the parent"
done

reusable
answer "$commit" '{"tree":{"sha":"aaaa"},"parents":[]}'
expect "a field is missing: full (parent)" 1 "unreadable answer: $commit"

reusable
answer "$compare" '{}'
expect "a field is missing: full (status)" 1 "unreadable answer: $compare"

reusable
answer "$pulls" '[]'
expect "no pull request: full" 1 "0 merged pull requests"

reusable
answer "$pulls" "[$(pull "$sha" main),$(pull "$sha" main)]"
expect "two merged pull requests: full" 1 "2 merged pull requests"

reusable
answer "$pulls" "[$(pull "$other_sha" main)]"
expect "the pull request was merged as another commit: full" 1 "0 merged pull requests"

reusable
answer "$pulls" "[$(pull "$sha" release)]"
expect "the pull request went into another branch: full" 1 "0 merged pull requests"

reusable
answer "$runs" '{"workflow_runs":[]}'
expect "no ci run on the head: full" 1 "no ci.yml run"

reusable
answer "$jobs" "$(job_list 101 "$(job verify success)")"
expect "more jobs than one page: full" 1 "1 of 101 jobs"

reusable
answer "$jobs" "$(job_list 0)"
expect "a run without jobs: full" 1 "0 of 0 jobs"

for path in "$pulls" "$commit" "$head_commit" "$compare" "$runs" "$jobs"; do
  reusable
  unanswered "$path"
  expect "API error: full ($path)" 1 "API error: $path"
done

for path in "$pulls" "$commit" "$head_commit" "$compare" "$runs" "$jobs"; do
  reusable
  answer "$path" '{"truncated'
  expect "malformed JSON: full ($path)" 1 "unreadable answer: $path"
done

reusable
answer "$pulls" "[{\"merged_at\":\"x\",\"merge_commit_sha\":\"$sha\",\"base\":{\"ref\":\"main\"}}]"
expect "a field is missing: full (head.sha)" 1 "unreadable answer: $pulls"

reusable
answer "$commit" '{"tree":{}}'
answer "$head_commit" '{"tree":{}}'
expect "a field is missing: full (tree.sha)" 1 "unreadable answer: $commit"

reusable
answer "$runs" "{\"workflow_runs\":[$(ci_run 20 completed '"success"'),{\"head_sha\":\"$head_sha\",\"event\":\"pull_request\",\"status\":\"queued\"}]}"
expect "a field is missing: full (run id)" 1 "unreadable answer: $runs"

reusable
answer "$jobs" '{"jobs":[]}'
expect "a field is missing: full (total_count)" 1 "unreadable answer: $jobs"

reusable
expect "no commit argument: full" 1 "usage:" "$repo"

exit "$failed"
