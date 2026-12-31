#!/usr/bin/env bash
# The one check: types, lint and tests. GitHub and the push guard run exactly this.
set -euo pipefail
cd "$(dirname "$0")/.."

# Documentation cannot break anything here. On GitHub, checks.yml asks the same script.
if [[ -z "${CI:-}" && "$(bash scripts/changed.sh)" == skip ]]; then
  echo "Only documentation changed since origin/main: nothing to test."
  exit 0
fi

# Mistakes in the workflows and shell scripts, found in seconds. Each tool is used if it is installed.
if command -v shellcheck >/dev/null; then shellcheck --severity=warning scripts/*.sh .githooks/pre-push e2e/ios/run.sh demo/make.sh; fi
if command -v actionlint >/dev/null; then actionlint; fi

# Install again only when the lockfile has changed since the last time.
[[ node_modules/.package-lock.json -nt package-lock.json ]] || npm ci
npm run check
