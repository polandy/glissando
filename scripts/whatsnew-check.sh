#!/usr/bin/env bash
# Checks whatsnew.md against CHANGELOG.md and the manifest (rules R1 to R5, docs/dev/app/WHATSNEW.md).
# Usage, from the repository root: scripts/whatsnew-check.sh [--base <ref>]
set -uo pipefail
exec node "$(dirname "$0")/../src/app/whatsnew/whatsnew-check-cli.ts" "$@"
