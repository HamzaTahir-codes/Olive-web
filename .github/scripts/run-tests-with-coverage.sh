#!/usr/bin/env bash
# Usage: run-tests-with-coverage.sh <workspace-name> <workspace-dir>
# Prefers a "test:coverage" script; otherwise runs "test -- --coverage" (vitest).
set -euo pipefail
ws="$1"
dir="$2"
if node -e "process.exit(require('./$dir/package.json').scripts?.['test:coverage'] ? 0 : 1)"; then
  npm run test:coverage -w "$ws"
else
  npm run test -w "$ws" -- --coverage
fi
