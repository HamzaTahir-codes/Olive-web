#!/usr/bin/env bash
# Builds every workspace under packages/* that defines a "build" script
# (e.g. @olivia/design-tokens) so apps can typecheck/build against them.
set -euo pipefail
shopt -s nullglob
for dir in packages/*/; do
  [ -f "$dir/package.json" ] || continue
  echo "Building shared package: $dir"
  npm run build --if-present -w "${dir%/}"
done
