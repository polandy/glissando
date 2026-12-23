#!/usr/bin/env bash
# Waits until the run's artifact list holds the given artifact: GitHub lists a fresh upload late,
# and actions/deploy-pages gives up on the first empty answer.
# Usage: wait-for-artifact.sh <artifact-id>
set -uo pipefail

readonly MAX_TRIES=30
readonly PAUSE_SECONDS=2

id="${1:?usage: wait-for-artifact.sh <artifact-id>}"

list_artifacts() {
  gh api "repos/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID/artifacts?per_page=100" \
    --jq '.artifacts[].id'
}
# The test replaces both.
listing="${ARTIFACT_LISTING:-list_artifacts}"
pause="${ARTIFACT_SLEEP:-sleep}"

for ((try = 1; try <= MAX_TRIES; try++)); do
  if ! ids="$("$listing")"; then
    echo "wait-for-artifact: listing the run's artifacts failed" >&2
    exit 1
  fi
  if grep -qxF "$id" <<<"$ids"; then
    echo "wait-for-artifact: artifact $id is listed (try $try)"
    exit 0
  fi
  [ "$try" -eq "$MAX_TRIES" ] || "$pause" "$PAUSE_SECONDS"
done
echo "wait-for-artifact: artifact $id is not listed after $MAX_TRIES tries" >&2
exit 1
