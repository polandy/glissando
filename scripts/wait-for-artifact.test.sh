#!/usr/bin/env bash
# Tests scripts/wait-for-artifact.sh with a fake listing and a fake sleep: nothing waits or calls GitHub.
set -uo pipefail
cd "$(dirname "$0")/.."

readonly id=4242
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

# Answers empty until the call numbered LISTED_AT, then lists the artifact; LISTING_EXIT fails it.
cat >"$tmp/list" <<'FAKE'
#!/usr/bin/env bash
echo call >>"$TMP/calls"
[ "${LISTING_EXIT:-0}" = 0 ] || { echo "HTTP 502" >&2; exit "$LISTING_EXIT"; }
echo 17 # another artifact of the run
[ "$(wc -l <"$TMP/calls")" -lt "$LISTED_AT" ] || echo 4242
FAKE
printf '#!/usr/bin/env bash\necho "$1" >>"$TMP/sleeps"\n' >"$tmp/sleep"
chmod +x "$tmp/list" "$tmp/sleep"

failures=0
check() { # what expected actual
  [ "$2" = "$3" ] && return
  echo "wait-for-artifact.test: $1: expected '$2', got '$3'" >&2
  failures=$((failures + 1))
}

run() { # listed-at [listing-exit]
  : >"$tmp/calls" && : >"$tmp/sleeps"
  output="$(TMP="$tmp" LISTED_AT="$1" LISTING_EXIT="${2:-0}" \
    ARTIFACT_LISTING="$tmp/list" ARTIFACT_SLEEP="$tmp/sleep" scripts/wait-for-artifact.sh "$id" 2>&1)"
  status=$?
  calls="$(wc -l <"$tmp/calls" | tr -d '[:space:]')"
  sleeps="$(wc -l <"$tmp/sleeps" | tr -d '[:space:]')"
}

run 1
check "listed at once: status" 0 "$status"
check "listed at once: pauses" 0 "$sleeps"

run 3
check "listed late: status" 0 "$status"
check "listed late: pauses" 2 "$sleeps"

run 1000
check "never listed: status" 1 "$status"
check "never listed: tries" 30 "$calls"
check "never listed: pauses" 29 "$sleeps"
check "never listed: names the id" 1 "$(grep -c "artifact $id is not listed" <<<"$output")"

run 1 1
check "listing fails: status" 1 "$status"
check "listing fails: tries" 1 "$calls"
check "listing fails: says so" 1 "$(grep -c "listing the run's artifacts failed" <<<"$output")"

[ "$failures" -eq 0 ]
