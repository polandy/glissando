#!/usr/bin/env bash
# Exit 0: the merged pull request's run already proved this commit's tree; 1: run everything.
# Usage: ci-tree-reuse.sh <owner/repo> <commit> (docs/dev/development.md)
set -uo pipefail

readonly WORKFLOW=ci.yml
readonly BASE_BRANCH=main
readonly EVENT=pull_request

full() {
  echo "ci-tree-reuse: full run: $1" >&2
  exit 1
}

[ "$#" -eq 2 ] && [ -n "$1" ] && [ -n "$2" ] || full "usage: ci-tree-reuse.sh <owner/repo> <commit>"
readonly repo="$1" commit="$2"

# Both set globals: `full` has to leave the script, which it cannot from a $(...) subshell.
fetch() { # path
  path="$1"
  json="$(gh api "$path" 2>/dev/null)" || full "API error: $path"
}
read_json() { # jq-arguments...
  value="$(jq -er "$@" <<<"$json" 2>/dev/null)" || full "unreadable answer: $path"
}

fetch "repos/$repo/commits/$commit/pulls?per_page=100"
read_json -c --arg commit "$commit" --arg base "$BASE_BRANCH" \
  'if type == "array" then . else error("no list") end
   | map(select(.merged_at != null and .merge_commit_sha == $commit and .base.ref == $base))'
json="$value"
read_json 'length'
[ "$value" -eq 1 ] || full "$value merged pull requests into $BASE_BRANCH have $commit as merge commit"
read_json '.[0].head.sha | strings | select(. != "")'
readonly head="$value"

tree_of() { # commit
  fetch "repos/$repo/git/commits/$1"
  read_json '.tree.sha | strings | select(. != "")'
}
tree_of "$commit"
readonly tree="$value"
read_json '.parents[0].sha | strings | select(. != "")'
readonly parent="$value"
tree_of "$head"
[ "$value" = "$tree" ] || full "tree differs from the pull request head $head"

# The run tested the head merged with the base of then, which is the head tree only if the head has it.
fetch "repos/$repo/compare/$parent...$head?per_page=1"
read_json '.status | strings'
[ "$value" = ahead ] || [ "$value" = identical ] || full "head $head does not contain the parent $parent"

fetch "repos/$repo/actions/workflows/$WORKFLOW/runs?head_sha=$head&event=$EVENT&per_page=100"
read_json --arg head "$head" --arg event "$EVENT" \
  '.workflow_runs
   | if type == "array" and all(.[]; .id | type == "number") then . else error("no runs") end
   | map(select(.head_sha == $head and .event == $event))
   | if length == 0 then "none" else max_by(.id) | "\(.id) \(.status) \(.conclusion)" end'
[ "$value" != none ] || full "no $WORKFLOW run of the $EVENT event on $head"
read -r run status conclusion <<<"$value"
[ "$status" = completed ] && [ "$conclusion" = success ] || full "run $run is $status/$conclusion"

fetch "repos/$repo/actions/runs/$run/jobs?filter=latest&per_page=100"
read_json \
  'if (.total_count | type) != "number" or (.jobs | type) != "array" then error("no jobs")
   elif .total_count != (.jobs | length) or .total_count == 0 then
     "received \(.jobs | length) of \(.total_count) jobs"
   else [.jobs[] | select(.conclusion != "success")]
     | if length == 0 then "ok" else "job \(.[0].name) is \(.[0].conclusion)" end
   end'
[ "$value" = ok ] || full "run $run: $value"

echo "ci-tree-reuse: reuse: run $run on $head passed the same tree" >&2
