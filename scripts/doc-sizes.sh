#!/usr/bin/env bash
# Fails when a docs/dev spec has grown past the point it should be split into one file per
# section (see docs/dev/APP.md and the split specs — docs/dev/LIBRARY.md and its siblings — for
# the pattern). ADRs record a decision as it was made and are never split, so they are excluded.
set -euo pipefail
cd "$(dirname "$0")/.."

limit_bytes=10240
failed=0

while IFS= read -r -d '' file; do
  bytes="$(wc -c <"$file")"
  if ((bytes > limit_bytes)); then
    echo "FAIL $file is $bytes bytes, over the ${limit_bytes}-byte limit"
    echo "  fix: split the document into one file per section and link them from its index"
    failed=1
  fi
done < <(find docs/dev -name '*.md' -not -path 'docs/dev/adr/*' -print0)

exit "$failed"
