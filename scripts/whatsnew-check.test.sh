#!/usr/bin/env bash
# Tests scripts/whatsnew-check.sh rule by rule (R1 to R5) on small repositories.
set -uo pipefail
check="$(cd "$(dirname "$0")" && pwd)/whatsnew-check.sh"
scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT
failed=0
case_number=0

HEADER=$'# What\'s new\n\nlanguages: de, en\nsince: 0.1.26\n'
DE=$'- **Neu.** Ein Satz. `Diashow`'
EN=$'- **New.** A sentence. `Slideshow`'
point_section() { printf '\n## %s\n\n### de\n\n%s\n\n### en\n\n%s\n' "$1" "${2:-$DE}" "$EN"; }
nothing_section() { printf '\n## %s\n\nnothing visible: server clean-up only\n' "$1"; }
changelog_section() { # version heading-kinds...
  local version="$1"
  shift
  printf '\n## [%s](https://example.invalid) (2026-12-26)\n' "$version"
  for kind in "$@"; do printf '\n### %s\n\n* **x:** y\n' "$kind"; done
}

# repo <manifest version> <whatsnew text> <changelog text>: a fresh repository, its path in $repo.
repo() {
  case_number=$((case_number + 1))
  repo="$scratch/$case_number"
  mkdir -p "$repo"
  git -C "$repo" init -q
  write "$@"
}
write() {
  printf '{".":"%s"}\n' "$1" >"$repo/.release-please-manifest.json"
  printf '%s' "$2" >"$repo/whatsnew.md"
  printf '# Changelog\n%s' "$3" >"$repo/CHANGELOG.md"
}
commit() { git -C "$repo" add -A && git -C "$repo" -c user.name=t -c user.email=t@t commit -qm "$1"; }

# expect <description> <exit code> [text the output must contain...] -- [check arguments...]
expect() {
  local description="$1" want="$2"
  shift 2
  local needles=()
  while [ "$#" -gt 0 ] && [ "$1" != -- ]; do
    needles+=("$1")
    shift
  done
  [ "${1:-}" = -- ] && shift
  local out got
  out="$(cd "$repo" && bash "$check" "$@" 2>&1)"
  got=$?
  if [ "$got" -ne "$want" ]; then
    printf 'FAIL: %s (exit %s, want %s)\n%s\n' "$description" "$got" "$want" "$out" >&2
    failed=1
  fi
  for needle in ${needles[@]+"${needles[@]}"}; do
    grep -qF -- "$needle" <<<"$out" || {
      printf 'FAIL: %s: output lacks "%s"\n%s\n' "$description" "$needle" "$out" >&2
      failed=1
    }
  done
}

released="$(changelog_section 0.1.25 Features "Bug Fixes")$(changelog_section 0.1.24 Features)"

repo 0.1.25 "$HEADER" "$released"
expect "a header without sections passes" 0

repo 0.1.26 "$HEADER" "$(changelog_section 0.1.26 "Bug Fixes")$released"
expect "a release with only fixes passes without a section" 0

repo 0.1.26 "$HEADER" "$(changelog_section 0.1.26 "Bug Fixes")$released"
rm "$repo/whatsnew.md"
expect "a missing whatsnew.md fails" 1 "whatsnew.md" "/whatsnew"

repo 0.1.25 "$HEADER$(point_section 0.1.26 '- broken')" "$released"
expect "R1: a point without its parts fails" 1 "R1" "0.1.26" "/whatsnew"

repo 0.1.25 "$HEADER$(printf '\n## 0.1.26\n\n### de\n\n%s\n' "$DE")" "$released"
expect "R1: a missing language fails" 1 "R1" "0.1.26" "en"

repo 0.1.25 "$HEADER$(nothing_section 0.1.24)$(nothing_section 0.1.25)" "$released"
expect "R2: sections out of order fail" 1 "R2" "0.1.25" "/whatsnew"

repo 0.1.25 "$HEADER$(point_section 0.1.27)$(point_section 0.1.26)" "$released"
expect "R2: two sections above the released version fail" 1 "R2" "0.1.27" "/whatsnew"

repo 0.1.25 "$HEADER$(point_section 0.1.26)$(nothing_section 0.1.25)" "$released"
expect "R2: one pending section above the released version passes" 0

repo 0.1.25 "$HEADER$(point_section 0.1.27)" "$released"
expect "R2: a pending section that is not the next version fails" 1 "R2" "0.1.27" "0.1.26" "/whatsnew"

repo 0.1.25 "$HEADER$(point_section 0.2.0)" "$released"
expect "R2: a pending minor step passes" 0

repo 0.1.25 "$HEADER$(point_section 1.0.0)" "$released"
expect "R2: a pending major step passes" 0

repo 0.1.25 "$HEADER$(nothing_section 0.1.23)" "$released"
expect "R3: a section the changelog does not have fails" 1 "R3" "0.1.23" "/whatsnew"

repo 0.1.26 "$HEADER" "$(changelog_section 0.1.26 Features "Bug Fixes")$released"
expect "R4: a release with features and no section fails" 1 "R4" "0.1.26" "/whatsnew release"

repo 0.1.26 "$HEADER$(point_section 0.1.27)" "$(changelog_section 0.1.26 Features)$released"
expect "R4: a pending heading one step too far fails on the release" 1 "R4" "0.1.26"

repo 0.1.26 "$HEADER$(point_section 0.1.26)" "$(changelog_section 0.1.26 Features)$released"
expect "R4: a release with features and its points passes" 0

repo 0.1.26 "$HEADER$(nothing_section 0.1.26)" "$(changelog_section 0.1.26 Features)$released"
expect "R4: a release with features marked nothing visible passes" 0

repo 0.1.25 "${HEADER/0.1.26/0.1.24}" "$released"
expect "R4: a release with features at or after since needs a section" 1 "R4" "0.1.25"

repo 0.1.25 "$HEADER" "$released"
expect "R4: a release with features before since passes" 0

# R5 compares with the base commit: 0.1.25 released with a text, 0.1.26 pending.
r5_base() {
  repo 0.1.25 "$HEADER$(point_section 0.1.26)$(point_section 0.1.25)$(nothing_section 0.1.24)" "$released"
  commit base
}
r5_base
write 0.1.25 "$HEADER$(point_section 0.1.26)$(point_section 0.1.25 $'- **Anders.** Ein Satz. `Diashow`')$(nothing_section 0.1.24)" "$released"
expect "R5: changing a released section fails" 1 "R5" "0.1.25" "/whatsnew" -- --base HEAD

r5_base
write 0.1.25 "$HEADER$(point_section 0.1.26)$(nothing_section 0.1.24)" "$released"
expect "R5: deleting a released section that is not the oldest fails" 1 "R5" "0.1.25" -- --base HEAD

r5_base
write 0.1.25 "$HEADER$(point_section 0.1.26)$(point_section 0.1.25)" "$released"
expect "R5: deleting the oldest section passes" 0 -- --base HEAD

r5_base
write 0.1.25 "$HEADER$(point_section 0.1.26 $'- **Anders.** Ein Satz. `Diashow`')$(point_section 0.1.25)$(nothing_section 0.1.24)" "$released"
expect "R5: changing the pending section passes" 0 -- --base HEAD

repo 0.1.25 "$HEADER$(point_section 0.1.25)" "$released"
commit fork
git -C "$repo" branch -q feature
write 0.1.26 "$HEADER$(nothing_section 0.1.26)$(point_section 0.1.25)" "$(changelog_section 0.1.26 "Bug Fixes")$released"
commit release
base_tip="$(git -C "$repo" rev-parse HEAD)"
git -C "$repo" checkout -q feature
expect "R5: a branch behind a base that released a section passes" 0 -- --base "$base_tip"

repo 0.1.25 "$HEADER" "$released"
rm "$repo/whatsnew.md"
commit base
write 0.1.25 "$HEADER" "$released"
expect "R5: a base without whatsnew.md passes" 0 -- --base HEAD

repo 0.1.25 "$HEADER" "$released"
expect "an unknown argument fails" 2 "--bogus" -- --bogus

exit "$failed"
