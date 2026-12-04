#!/usr/bin/env bash
# Every gate the repository runs in CI, run locally in order. Requires the
# pinned lt (`pnpm run lt:pin`), Docker for the database/playground gates, and
# Go for the full three-target parity check.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

step() {
  printf '\n== %s ==\n' "$1"
}

step "lt pin"
bash tools/lt-pin.sh

step "drizzle verify (typecheck, three targets, parity)"
# CI=1 makes drizzle/verify.sh fail instead of silently skipping Go.
CI=1 bash drizzle/verify.sh

step "database roundtrip (postgres + mysql)"
bash drizzle/verify-db.sh

step "playground gate"
bash drizzle/playground.sh

step "schema drift"
pnpm run schema:check

step "site"
pnpm run site:verify

step "rust workspace"
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace

printf '\nverify:all: ok\n'
