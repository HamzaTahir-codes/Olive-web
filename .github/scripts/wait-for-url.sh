#!/usr/bin/env bash
# Usage: wait-for-url.sh <url> [timeout_seconds]
# Polls until the URL returns HTTP 2xx/3xx or the timeout elapses.
set -euo pipefail
url="$1"
timeout="${2:-60}"
deadline=$(( $(date +%s) + timeout ))
until code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "$url") && [[ "$code" =~ ^[23] ]]; do
  if (( $(date +%s) >= deadline )); then
    echo "::error::Timed out after ${timeout}s waiting for $url (last status: ${code:-none})"
    exit 1
  fi
  sleep 2
done
echo "$url is up (HTTP $code)"
