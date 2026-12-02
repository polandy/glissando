#!/usr/bin/env bash
# Fails on a module-boundary violation that is not in the baseline (ADR-0062).
# After fixing a baselined one: scripts/module-boundaries.sh --update-baseline.
set -uo pipefail
cd "$(dirname "$0")/.."

config=.dependency-cruiser.cjs
baseline=.dependency-cruiser-known-violations.json
if [[ "${1:-}" == --update-baseline ]]; then
  npx depcruise src server --config "$config" --output-type baseline >"$baseline"
  npx prettier --write "$baseline" >/dev/null
  exit
fi
npx depcruise src server --config "$config" --ignore-known "$baseline" --output-type err
