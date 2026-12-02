#!/usr/bin/env bash
# Playground gate: stage, run on three targets, compare with drizzle, render,
# and fail if the committed evidence is stale.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

if [ ! -x .lt/venv/bin/python ]; then
  python3 -m venv .lt/venv
fi

cargo run --quiet --bin sql-builder -- build

cleanup() {
  docker compose -f docker-compose.test.yml down -v >/dev/null 2>&1 || true
}
trap cleanup EXIT
docker compose -f docker-compose.test.yml up -d --wait postgres mysql

DB_TESTS=1 bun drizzle/playground/build.ts

echo "== evidence is current =="
if ! git diff --exit-code -- drizzle/playground/evidence.json drizzle/playground/usage.json; then
  echo "playground: evidence/usage changed; commit the regenerated files" >&2
  exit 1
fi
