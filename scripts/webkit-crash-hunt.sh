#!/usr/bin/env bash
# Temporary: loops the WebKit browser tests for $1 minutes as CI runs them; prints native stacks.
set -uo pipefail
cd "$(dirname "$0")/.."
image="$(sed -n 's/^ *image: *\(mcr\.microsoft\.com\/playwright@[^ ]*\).*/\1/p' .github/workflows/ci.yml)"
cores="$RUNNER_TEMP/cores"
mkdir -p "$cores" && chmod 777 "$cores"
sudo sysctl -w kernel.core_pattern=/cores/core.%e.%p >/dev/null
lscpu | grep -E 'Model name|Flags' | grep -oE 'Model name.*|avx512f' | head -2
docker run -d --name hunt --init --ipc=host --ulimit core=-1 -e HOME=/root -e DEBUG=pw:browser,vitest:browser:playwright \
  -v "$cores:/cores" -v "$PWD:/w" -w /w "$image" sleep infinity >/dev/null
docker exec hunt sh -c 'git config --global --add safe.directory /w; apt-get update -qq; apt-get install -y -qq gdb >/dev/null; npx -y node@26.9.0 --version; npm ci --no-fund --no-audit' 2>&1 | tail -3
end=$((SECONDS + $1 * 60)) run=0 lost=0
while ((SECONDS < end)); do
  run=$((run + 1))
  # Each CI job starts without a shader or a dependency cache.
  docker exec hunt sh -c 'mkdir -p /old; mv /root/.cache "/old/cache.$$" 2>/dev/null; mv node_modules/.vite "/old/vite.$$" 2>/dev/null; true'
  docker exec hunt npx vitest run --project "browser (webkit*)" >run.log 2>&1
  code=$?
  sed -i 's/\x1b\[[0-9;]*m//g' run.log
  echo "run $run exit $code $(grep -E '^ +(Tests|Duration) ' run.log | tr -s ' ' | tr '\n' ';')"
  if ((code != 0)); then
    grep -nE 'FAIL|page crashed|connection was closed|Failed to run|WebProcess.*(ERROR|CRIT)|terminate|assert|navigat|reload' run.log | cut -c1-260 | head -40
    grep -q 'page crashed\|connection was closed' run.log && lost=$((lost + 1)) && grep -E 'pw:browser' run.log | grep -vE 'ALSA|OpenH264|D-Bus' | tail -25 | cut -c1-260
  fi
  for core in "$cores"/core.*; do
    [[ -e "$core" ]] || continue
    echo "CORE $(basename "$core") in run $run"
    docker exec hunt sh -c "DEBUGINFOD_URLS= timeout 120 gdb -nx -batch -ex 'bt 45' -ex 'echo THREADS\n' -ex 'thread apply all bt 12' /ms-playwright/webkit-2359/minibrowser-wpe/bin/WPEWebProcess '/cores/$(basename "$core")' 2>/dev/null" >stack.txt
    sed -n '/^#0/,/^THREADS/p' stack.txt | cut -c1-200
    echo "main thread:"; tac stack.txt | sed '/^Thread/q' | tac | cut -c1-200
    grep -E '^Thread|^#[0-7] ' stack.txt | cut -c1-170 | grep -vE 'llvmpipe-' | head -150
    sudo mv "$core" "$RUNNER_TEMP/$(basename "$core").seen"
  done
done
echo "RESULT runs=$run lost=$lost"
