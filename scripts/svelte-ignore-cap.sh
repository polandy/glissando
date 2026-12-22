#!/usr/bin/env bash
# Caps the svelte-ignore state_referenced_locally comments so the count can only go down. A value
# read once at creation goes through initialOf (src/app/components/initial-of.ts) instead.
# Lower CAP when you remove ignores; raising it needs an owner decision.
set -uo pipefail
cd "$(dirname "$0")/.."

CAP=66
count="$(grep -rn 'svelte-ignore state_referenced_locally' src | wc -l)"

if ((count > CAP)); then
  echo "FAIL $count svelte-ignore state_referenced_locally comments, cap is $CAP; use initialOf(() => value):"
  echo "  fix: use initialOf(() => value)"
  grep -rn 'svelte-ignore state_referenced_locally' src
  exit 1
fi
if ((count < CAP)); then
  echo "FAIL only $count svelte-ignore state_referenced_locally comments left; lower CAP in scripts/svelte-ignore-cap.sh from $CAP to $count"
  echo "  fix: lower CAP in scripts/svelte-ignore-cap.sh from $CAP to $count"
  exit 1
fi
