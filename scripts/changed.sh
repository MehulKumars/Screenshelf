#!/usr/bin/env bash
# Says whether the changes since BASE (default origin/main) need a job: prints "run" or "skip".
#   changed.sh [BASE] [check|phone]
# "check" is the types, lint and tests. "phone" is the two nightly tests of the finished app.
# scripts/check.sh and GitHub both ask this. When it cannot tell, it says "run".
set -uo pipefail
cd "$(dirname "$0")/.." || { echo run; exit 0; }
job=${2:-check}
from=$(git merge-base "${1:-origin/main}" HEAD 2>/dev/null) || { echo run; exit 0; }
# Uncommitted and new files count too. A renamed file counts under both names.
files=$(git diff --name-only --no-renames "$from" && git ls-files --others --exclude-standard) || { echo run; exit 0; }

case $job in
  check) cannot='\.md$|^docs/' ;; # Documentation only. The demo's scripts are linted, so they count.
  phone) # Words and demo pictures do not change the app.
    cannot='\.md$|^docs/|^demo/'
    # No changes at all means there is nothing new to try.
    [[ -n "$files" ]] || { echo skip; exit 0; }
    ;;
  *) echo run; exit 0 ;;
esac
if [[ -n "$files" ]] && ! grep -qvE "$cannot" <<<"$files"; then echo skip; else echo run; fi
