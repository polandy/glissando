#!/usr/bin/env bash
# Lints .github/workflows with actionlint (syntax, expressions, shell) and zizmor (security),
# each from a digest-pinned image. Needs Docker.
set -uo pipefail
cd "$(dirname "$0")/.."

readonly ACTIONLINT_IMAGE=rhysd/actionlint@sha256:b1934ee5f1c509618f2508e6eb47ee0d3520686341fec936f3b79331f9315667 # 1.7.12
readonly ZIZMOR_IMAGE=ghcr.io/zizmorcore/zizmor@sha256:ecd3ffe6158de1322e05a044ed43749bee12b1dccb7e1a7859bc6ac4b2a1c516 # 1.33.1

failed=0
run() { # image args...
  local image="$1"
  shift
  docker run --rm --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD:/repo:ro" -w /repo "$image" "$@" || failed=1
}

run "$ACTIONLINT_IMAGE" -color
run "$ZIZMOR_IMAGE" --offline --no-progress .github
exit "$failed"
