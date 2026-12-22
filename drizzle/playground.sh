#!/usr/bin/env bash
# Playground gate: stage, run on three targets, compare with drizzle, render,
# and fail if the committed evidence is stale.
#
#   ./drizzle/playground.sh            regenerate evidence and fail if it changed
#   ./drizzle/playground.sh --refresh  regenerate and keep the new evidence
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

refresh=0
for arg in "$@"; do
  case "$arg" in
    --refresh) refresh=1 ;;
    -h|--help) sed -n '2,6p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "playground: unknown argument $arg" >&2; exit 2 ;;
  esac
done

if [ ! -x .lt/venv/bin/python ]; then
  python3 -m venv .lt/venv
fi

cargo run --quiet --bin sql-builder -- playground drizzle

if [ "$refresh" -eq 1 ]; then
  echo "== evidence refreshed =="
  exit 0
fi

echo "== evidence is current =="
if ! git diff --exit-code -- drizzle/playground/evidence.json drizzle/playground/usage.json; then
  echo "playground: evidence/usage changed; commit the regenerated files" >&2
  exit 1
fi
