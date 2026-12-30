#!/usr/bin/env bash
# Says whether the changes since BASE (default origin/main) need a job: prints "run" or "skip".
#   changed.sh [BASE] [check|android|ios]
# "check" is the types, lint and tests. "android" and "ios" are the nightly tests of the finished app.
# scripts/check.sh and GitHub both ask this. When it cannot tell, it says "run".
set -uo pipefail
cd "$(dirname "$0")/.." || { echo run; exit 0; }
job=${2:-check}
from=$(git merge-base "${1:-origin/main}" HEAD 2>/dev/null) || { echo run; exit 0; }
# Uncommitted and new files count too. A renamed file counts under both names.
files=$(git diff --name-only --no-renames "$from" && git ls-files --others --exclude-standard) || { echo run; exit 0; }

case $job in
  check) cannot='\.md$|^docs/' ;; # Documentation only. The demo's scripts are linted, so they count.
  android | ios)
    # What cannot change either app: words, the demo, the computer's own tests and checks.
    cannot='\.md$|^docs/|^demo/|^tests/|^scripts/|^\.githooks/|^eslint\.config\.js$|^vitest\.config\.mts$|^e2e/preview\.mjs$'
    cannot+='|^\.github/(dependabot\.yml|workflows/(checks|codeql)\.yml)$'
    # And what belongs to the other phone only.
    if [[ $job == android ]]; then
      cannot+='|^e2e/ios/|^modules/screenshot-reader/ios/|^\.github/workflows/ios\.yml$'
    else
      cannot+='|^e2e/android\.mjs$|^modules/screenshot-reader/android/|^\.github/(actions/|workflows/android\.yml$)'
    fi
    # No changes at all means there is nothing new to try.
    [[ -n "$files" ]] || { echo skip; exit 0; }
    ;;
  *) echo run; exit 0 ;;
esac
if [[ -n "$files" ]] && ! grep -qvE "$cannot" <<<"$files"; then echo skip; else echo run; fi
