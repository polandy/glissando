#!/usr/bin/env bash
# Fix-Class trailers: `check` validates a commit/PR message on stdin (title, blank line, body);
# `count [--since D] [--until D] [ref]` counts the classes of fix commits. See docs/dev/workflow/WORKING_AGREEMENT.md.
set -uo pipefail

readonly CLASSES=(stale-state missed-mapping engine-difference layout other)

check() {
  local message title class
  message="$(cat)"
  title="$(head -n1 <<<"$message")"
  grep -qE '^fix(\([^)]*\))?!?:' <<<"$title" || return 0
  class="$(sed -nE 's/^Fix-Class:[[:space:]]*(.*[^[:space:]])[[:space:]]*$/\1/p' <<<"$message" | tail -n1)"
  if [ -z "$class" ]; then
    echo "a fix needs a 'Fix-Class: <class>' trailer; one of: ${CLASSES[*]}" >&2
    return 1
  fi
  printf '%s\n' "${CLASSES[@]}" | grep -qx -- "$class" || {
    echo "unknown Fix-Class '$class'; one of: ${CLASSES[*]}" >&2
    return 1
  }
}

# A bare YYYY-MM-DD gets a fixed time so git does not fill in the current time of day.
day_bound() { # date time
  if [[ "$1" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]]; then echo "$1T$2"; else echo "$1"; fi
}

count() {
  local since=() ref=HEAD
  while [ $# -gt 0 ]; do
    case "$1" in
      --since) since+=("--since=$(day_bound "$2" 00:00:00)"); shift 2 ;;
      --until) since+=("--until=$(day_bound "$2" 23:59:59)"); shift 2 ;;
      *) ref="$1"; shift ;;
    esac
  done
  # %x00 separates commits; a fix subject is "fix" or "fix(scope)", optionally "!".
  git log "${since[@]}" --format='%s%x1f%(trailers:key=Fix-Class,valueonly,separator=%x20)%x00' "$ref" |
    tr '\0' '\n' | awk -F '\037' '
      /^fix(\([^)]*\))?!?:/ { class = $2; gsub(/^[ \n]+|[ \n]+$/, "", class); n[class == "" ? "unclassified" : class]++ }
      END { for (c in n) print c, n[c] }' | sort -k2,2nr -k1,1
}

case "${1:-}" in
  check) check ;;
  count) shift; count "$@" ;;
  *) echo "usage: $0 check < message | count [--since D] [--until D] [ref]" >&2; exit 2 ;;
esac
