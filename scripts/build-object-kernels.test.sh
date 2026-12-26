#!/usr/bin/env bash
# Tests that scripts/build-object-kernels.sh --check works when the container's user is not the
# caller, as under rootless Docker, that it runs as linux/amd64 with a work directory inside the checkout,
# and that it still fails on a differing build. Nothing is downloaded or compiled.
set -uo pipefail
cd "$(dirname "$0")/.."

readonly committed=src/focus/onnx/object-kernels.wasm
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/bin"

# Logs its arguments, then writes BUILT_WASM to the directory mounted at /out, but only if any user may write there.
cat >"$tmp/bin/docker" <<'FAKE'
#!/usr/bin/env bash
printf '%s\n' "$@" >"$DOCKER_ARGS"
for arg in "$@"; do
  [[ "$arg" == *:/out ]] && out="${arg%:/out}"
done
[ -n "$(find "$out" -maxdepth 0 -perm -o=wx)" ] || { echo "/out: Permission denied" >&2; exit 1; }
cp "$BUILT_WASM" "$out/object_kernels.wasm"
FAKE
printf '#!/usr/bin/env bash\n' | tee "$tmp/bin/curl" "$tmp/bin/tar" >/dev/null
# Reads its input like the real tool, so a piping caller never dies of SIGPIPE.
printf '#!/usr/bin/env bash\ncat >/dev/null\n' >"$tmp/bin/sha256sum"
chmod +x "$tmp/bin/"*

failures=0
check() { # what expected actual
  [ "$2" = "$3" ] && return
  echo "build-object-kernels.test: $1: expected '$2', got '$3'" >&2
  failures=$((failures + 1))
}

run() { # built-wasm
  output="$(BUILT_WASM="$1" DOCKER_ARGS="$tmp/docker-args" PATH="$tmp/bin:$PATH" scripts/build-object-kernels.sh --check 2>&1)"
  status=$?
  out_dir="$(sed -n 's|:/out$||p' "$tmp/docker-args")"
  work="${out_dir%/out}"
}

check_work_removed() { # case
  check "$1: the work directory was made" 1 "$([ -n "$work" ] && echo 1)"
  check "$1: the work directory is removed" "" "$(ls -d "$work" 2>/dev/null)"
}

run "$committed"
check "same build, container user is not the caller: status" 0 "$status"
check "same build, container user is not the caller: output" "" "$output"
check_work_removed "same build"

check "the container runs as linux/amd64 on every host" linux/amd64 "$(sed -n '/^--platform$/{n;p;}' "$tmp/docker-args")"

mounts="$(sed -n 's|^\(/.*\):/[^:]*\(:ro\)\{0,1\}$|\1|p' "$tmp/docker-args")"
check "the container's mounts: count" 4 "$(grep -c . <<<"$mounts")"
check "the container's mounts outside the checkout" "" "$(grep -vF "$PWD/" <<<"$mounts")"
check "the work directory is ignored by git" "$work/x" "$(git check-ignore "$work/x")"
check "the work directory is outside the fingerprinted sources" "" "$(grep -F "$PWD/wasm/" <<<"$work")"

echo "another build" >"$tmp/other.wasm"
run "$tmp/other.wasm"
check "differing build: status" 1 "$status"
check "differing build: says so" 1 "$(grep -c "is not what wasm/object-kernels/ builds to" <<<"$output")"
check_work_removed "differing build"

run "$tmp/missing.wasm"
check "failing container: status" 1 "$status"
check_work_removed "failing container"

[ "$failures" -eq 0 ]
