#!/usr/bin/env bash
# Fails when a check script prints a FAIL line without a fix line right after it.
set -uo pipefail
cd "$(dirname "$0")/.."

lookahead=2
failed=0
seen=0
while IFS=: read -r file number _; do
  seen=1
  if ! sed -n "$((number + 1)),$((number + lookahead))p" "$file" | grep -qE "^[[:space:]]*echo [\"']  fix:"; then
    echo "FAIL $file:$number has no fix line"
    echo "  fix: add an echo '  fix: ...' line after it"
    failed=1
  fi
done < <(grep -rnF 'echo "FAIL' scripts --include='*.sh' --exclude='*.test.sh')

# No match at all means the search is broken, not that every script is fine.
if ((!seen)); then
  echo "FAIL no FAIL line found under scripts/"
  echo "  fix: repair the search pattern in scripts/fail-messages.test.sh"
  failed=1
fi
exit "$failed"
