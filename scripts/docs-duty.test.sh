#!/usr/bin/env bash
# Tests scripts/docs-duty.sh against a small map.
set -uo pipefail
cd "$(dirname "$0")/.."
map="$(mktemp)"
trap 'rm -f "$map"' EXIT
printf '%s\n' '# c' 'src/a/ -> docs/A.md docs/a/' 'server/share- -> docs/S.md' 'server/ -> docs/V.md' >"$map"
failed=0
run() { # description want files [message]
  DOCS_DUTY_MAP="$map" DOCS_DUTY_FILES="$3" scripts/docs-duty.sh origin/main <<<"${4:-}" >/dev/null 2>&1
  local got=$?
  [ "$got" -eq "$2" ] || { echo "FAIL: $1 (exit $got, want $2)" >&2; failed=1; }
}
run "code without doc fails" 1 $'src/a/x.ts'
run "code with the doc passes" 0 $'src/a/x.ts\ndocs/A.md'
run "code with a doc in the folder passes" 0 $'src/a/x.ts\ndocs/a/B.md'
run "tests alone pass" 0 $'src/a/x.test.ts\nsrc/a/testing/y.ts'
run "harnesses and rigs alone pass" 0 $'src/a/x-harness.ts\nsrc/a/x-harness-cards.ts\nsrc/a/x-rig.ts'
run "repository contracts alone pass" 0 $'server/repository-contract.ts\nserver/repository-contract-music.ts'
run "a name that only starts like a rig needs the doc" 1 $'src/a/x-rigging.ts'
run "unmapped code passes" 0 $'src/b/x.ts'
run "a partial prefix matches" 1 $'server/share-token.ts'
run "the longest prefix owns a file" 0 $'server/share-token.ts\ndocs/S.md'
run "the general rule still applies to other files" 1 $'server/x.ts\ndocs/S.md'
run "a dot in an exemption is literal" 1 $'src/a/x.ts' 'Docs-Exempt: src/a/: '
run "a regex-like exemption prefix does not match" 1 $'src/a/x.ts' 'Docs-Exempt: src/.*: x'
run "an exemption with a reason passes" 0 $'src/a/x.ts' 'Docs-Exempt: src/a/: pure refactor'
run "an exemption without a reason fails" 1 $'src/a/x.ts' 'Docs-Exempt: src/a/:'
run "an exemption for another prefix fails" 1 $'src/a/x.ts' 'Docs-Exempt: server/share-: x'
exit "$failed"
