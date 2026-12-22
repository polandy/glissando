#!/usr/bin/env bash
# Fails when a source file has grown past the point it should be split along its seams (a pure
# helper module, a sub-component, one test file per behaviour group).
set -euo pipefail
cd "$(dirname "$0")/.."

limit_lines=300
failed=0

# Excluded, by explicit path pattern: pure data is not logic and gains nothing from a split —
# the i18n catalogues (one entry per line), test fixtures (*-fixture.ts, *-fixtures.ts), and
# src/import/libav/ (vendored third-party code we do not edit). Logic files keep the limit.
while IFS= read -r -d '' file; do
  lines="$(wc -l <"$file")"
  if ((lines > limit_lines)); then
    echo "FAIL $file is $lines lines, over the ${limit_lines}-line limit"
    echo "  fix: split the file along its seams: a pure helper module, a sub-component, or one test file per behaviour group"
    failed=1
  fi
done < <(find src e2e scripts server build deploy -type f \
  \( -name '*.ts' -o -name '*.svelte' -o -name '*.js' -o -name '*.mjs' -o -name '*.sh' \) \
  -not -path 'src/app/i18n/catalogue-*.ts' -not -path 'src/*-fixture.ts' -not -path 'src/*-fixtures.ts' \
  -not -path 'src/import/libav/*' -print0)

exit "$failed"
