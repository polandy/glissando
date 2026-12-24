#!/usr/bin/env bash
# Tests that scripts/build-object-kernels.sh --check works when the container's user is not the
# caller, as under rootless Docker, and still fails on a differing build. Nothing is downloaded or compiled.
set -uo pipefail
cd "$(dirname "$0")/.."

readonly committed=src/focus/onnx/object-kernels.wasm
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/bin"

# Writes BUILT_WASM to the directory mounted at /out, but only if any user may write there.
cat >"$tmp/bin/docker" <<'FAKE'
#!/usr/bin/env bash
for arg in "$@"; do
  [[ "$arg" == *:/out ]] && out="${arg%:/out}"
done
[ -n "$(find "$out" -maxdepth 0 -perm -o=wx)" ] || { echo "/out: Permission denied" >&2; exit 1; }
cp "$BUILT_WASM" "$out/object_kernels.wasm"
FAKE
printf '#!/usr/bin/env bash\n' | tee "$tmp/bin/curl" "$tmp/bin/tar" "$tmp/bin/sha256sum" >/dev/null
chmod +x "$tmp/bin/"*

failures=0
check() { # what expected actual
  [ "$2" = "$3" ] && return
  echo "build-object-kernels.test: $1: expected '$2', got '$3'" >&2
  failures=$((failures + 1))
}

run() { # built-wasm
  output="$(BUILT_WASM="$1" PATH="$tmp/bin:$PATH" scripts/build-object-kernels.sh --check 2>&1)"
  status=$?
}

run "$committed"
check "same build, container user is not the caller: status" 0 "$status"
check "same build, container user is not the caller: output" "" "$output"

echo "another build" >"$tmp/other.wasm"
run "$tmp/other.wasm"
check "differing build: status" 1 "$status"
check "differing build: says so" 1 "$(grep -c "is not what wasm/object-kernels/ builds to" <<<"$output")"

[ "$failures" -eq 0 ]
