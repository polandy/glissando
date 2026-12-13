#!/usr/bin/env bash
# Docs duty: a changed code path in docs/dev/docs-duty.map needs a changed doc of its rule, or a
# `Docs-Exempt: <prefix>: <reason>` line. Usage: docs-duty.sh <base-ref> [extra message on stdin]
# Reads changed files from `git diff base...HEAD` (or DOCS_DUTY_FILES, one per line, for tests).
set -uo pipefail
cd "$(dirname "$0")/.."

map="${DOCS_DUTY_MAP:-docs/dev/docs-duty.map}"
base="${1:-origin/main}"
if [ -n "${DOCS_DUTY_FILES+x}" ]; then
  files="$DOCS_DUTY_FILES"
  messages=""
else
  files="$(git diff --name-only "$base...HEAD")" || { echo "docs-duty: cannot diff against $base" >&2; exit 2; }
  messages="$(git log --format=%B "$base..HEAD")"
fi
[ -t 0 ] || messages="$messages"$'\n'"$(timeout 5 cat)"

is_test() { [[ "$1" =~ \.(test|browser\.test)\.ts$ || "$1" =~ (^|/)testing/ || "$1" =~ -fixtures?\.ts$ ]]; }
touches() { # file path...: does the file lie under one of the doc paths?
  local file="$1" doc
  shift
  for doc in "$@"; do
    case "$doc" in */) [[ "$file" == "$doc"* ]] && return 0 ;; *) [ "$file" = "$doc" ] && return 0 ;; esac
  done
  return 1
}
exempt() { # prefix
  local message
  while IFS= read -r message; do
    [[ "$message" =~ ^Docs-Exempt:[[:space:]]*(.*[^[:space:]:])[[:space:]]*:[[:space:]]*[^[:space:]] ]] &&
      [ "${BASH_REMATCH[1]}" = "$1" ] && return 0
  done <<<"$messages"
  return 1
}
# The longest matching prefix owns a file, so a specific rule overrides a general one.
owner() { # file -> prefix
  local best="" line prefix
  while IFS= read -r line; do
    [[ -z "$line" || "$line" == \#* ]] && continue
    prefix="${line%% -> *}"
    [[ "$1" == "$prefix"* && ${#prefix} -gt ${#best} ]] && best="$prefix"
  done <"$map"
  printf '%s' "$best"
}

failed=0
while IFS= read -r line; do
  [[ -z "$line" || "$line" == \#* ]] && continue
  prefix="${line%% -> *}"
  read -ra docs <<<"${line#* -> }"
  code=""
  while IFS= read -r file; do
    [ -z "$file" ] && continue
    [[ "$file" == "$prefix"* && "$(owner "$file")" == "$prefix" ]] && ! is_test "$file" && ! touches "$file" "${docs[@]}" && code="$file"
  done <<<"$files"
  [ -z "$code" ] && continue
  documented=0
  while IFS= read -r file; do
    [ -n "$file" ] && touches "$file" "${docs[@]}" && documented=1
  done <<<"$files"
  [ "$documented" -eq 1 ] && continue
  exempt "$prefix" && continue
  echo "docs-duty: $code changed under $prefix but none of: ${docs[*]}" >&2
  echo "  update the doc, or add a line 'Docs-Exempt: $prefix: <reason>' to the PR body" >&2
  failed=1
done <"$map"
exit "$failed"
