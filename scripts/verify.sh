#!/usr/bin/env bash
# The verify-before-finishing target; CI runs it as its "verify" job. Quiet on success,
# a failing step's output in full. The steps are independent and run in parallel.
set -uo pipefail
cd "$(dirname "$0")/.."

# Each step is a name and a command array; steps run in parallel, the unit tests last and alone.
step_names=()
step_cmds=()
add_step() { # name command...
  step_names+=("$1")
  shift
  step_cmds+=("$(printf '%q ' "$@")")
}
skipped=()

add_step format npx prettier --check --cache .
add_step module-boundaries scripts/module-boundaries.sh
add_step doc-sizes scripts/doc-sizes.sh
add_step source-sizes scripts/source-sizes.sh
add_step fix-classes scripts/fix-classes.test.sh
add_step docs-duty-test scripts/docs-duty.test.sh
add_step ci-tree-reuse-test scripts/ci-tree-reuse.test.sh
add_step ci-browser-debug scripts/ci-browser-debug.test.sh
add_step ci-concurrency scripts/ci-concurrency.test.sh
add_step fail-messages scripts/fail-messages.test.sh
add_step test-first-test scripts/test-first.test.sh
add_step code-map scripts/code-map.sh
add_step code-map-test scripts/code-map.test.sh
add_step raw-error-text scripts/no-raw-error-text.sh
add_step svelte-ignore-cap scripts/svelte-ignore-cap.sh
add_step unused-exports scripts/unused-exports.sh
add_step pins scripts/pins.sh
add_step object-kernels-test scripts/build-object-kernels.test.sh
add_step release-pages scripts/release-pages.test.sh
add_step wait-for-artifact scripts/wait-for-artifact.test.sh
add_step e2e-ids scripts/e2e-ids.sh
add_step e2e-absences scripts/e2e-absences.sh
# R5 of the whatsnew check compares with the base and needs its history; CI's shallow checkout runs R1 to R4.
add_step whatsnew bash -c 'bash scripts/whatsnew-check.test.sh && if git merge-base origin/main HEAD >/dev/null 2>&1; then bash scripts/whatsnew-check.sh --base origin/main; else bash scripts/whatsnew-check.sh; fi'
add_step lint npx eslint --concurrency auto .
add_step typecheck npx svelte-check --fail-on-warnings
add_step typecheck-sw npx tsc -p src/sw/tsconfig.json
add_step build npx vite build
add_step build-server npm run --silent build:server
# The kernels' rebuild and the workflow lint need Docker; without it the unit test's source fingerprint still catches a stale .wasm.
if docker info >/dev/null 2>&1; then
  add_step object-kernels scripts/build-object-kernels.sh --check
  add_step workflow-lint scripts/workflow-lint.sh
else
  skipped+=("object-kernels, workflow-lint (need Docker)")
fi
# The docs duty needs the base branch's history; CI runs it in its own job with the PR body.
if git merge-base origin/main HEAD >/dev/null 2>&1; then
  add_step type-assertion-baseline scripts/type-assertions-baseline.sh origin/main
  add_step docs-duty bash -c 'scripts/docs-duty.sh origin/main </dev/null'
  add_step test-first scripts/test-first.sh origin/main
else
  skipped+=("docs-duty, type-assertion-baseline, test-first (no origin/main history)")
fi
# Only CI runs these.
skipped+=("image (deploy/test-image.sh)" "browser tests and e2e, three engines (scripts/browser-tests.sh, scripts/e2e.sh)")

outdir="$(mktemp -d)"
trap 'rm -rf "$outdir"' EXIT

failed=0

run_group() {
  local i
  for i in "${!group_names[@]}"; do
    eval "${group_cmds[$i]}" >"$outdir/$i" 2>&1 &
    pids[i]=$!
  done
  for i in "${!group_names[@]}"; do
    if wait "${pids[$i]}"; then
      echo "ok   ${group_names[$i]}"
    else
      echo "FAIL ${group_names[$i]}"
      echo "  fix: follow the output below, then run npm run verify again"
      cat "$outdir/$i"
      failed=1
    fi
  done
}

group_names=("${step_names[@]}")
group_cmds=("${step_cmds[@]}")
run_group
group_names=(test)
group_cmds=("npx vitest run --project unit")
run_group
printf 'skipped here, run only in CI: %s\n' "${skipped[*]}"
exit "$failed"
