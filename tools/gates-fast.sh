#!/usr/bin/env bash
# Fast gate for the pre-push hook: formatting, schema IR drift, and the drizzle
# parity gate. The full matrix (databases, playground, site, Rust workspace) is
# `pnpm run verify:all`.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

if [ -z "${LT_BIN:-}" ] && ! command -v lt >/dev/null 2>&1 && [ ! -x .lt/bin/lt ]; then
  echo "gates:fast: lt is missing; run 'pnpm run lt:pin' first" >&2
  exit 1
fi

echo "== rustfmt =="
cargo fmt --all --check

echo "== schema drift =="
pnpm run schema:check

echo "== drizzle parity =="
bash drizzle/verify.sh
