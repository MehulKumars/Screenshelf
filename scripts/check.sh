#!/usr/bin/env bash
# The one check: types, lint and tests. GitHub and the push guard run exactly this.
set -euo pipefail
cd "$(dirname "$0")/.."
# Install again only when the lockfile has changed since the last time.
[[ node_modules/.package-lock.json -nt package-lock.json ]] || npm ci
npm run check
