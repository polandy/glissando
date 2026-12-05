#!/usr/bin/env bash
# The type-assertion baseline (eslint-suppressions.json) may only shrink; see docs/dev/LINT_RULES.md.
set -uo pipefail
cd "$(dirname "$0")/.."
exec node scripts/type-assertions/baseline-growth-cli.ts "${1:-origin/main}"
