#!/usr/bin/env bash
# Local gate for gntrees-sql-builder.
#
#   ./scripts/check.sh            fmt + clippy + workspace tests + schema drift + drizzle parity
#   ./scripts/check.sh --full     + database roundtrip, playgrounds, site verify
#   ./scripts/check.sh --refresh  same as --full, regenerating playground evidence
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

full=0
refresh=0
for arg in "$@"; do
  case "$arg" in
    --full) full=1 ;;
    --refresh) full=1; refresh=1 ;;
    -h|--help) sed -n '2,6p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "check: unknown argument $arg" >&2; exit 2 ;;
  esac
done

if [ -z "${LT_BIN:-}" ] && ! command -v lt >/dev/null 2>&1 && [ ! -x .lt/bin/lt ]; then
  echo "check: lt is missing; run 'pnpm run lt:pin' first" >&2
  exit 1
fi

echo "== rustfmt =="
cargo fmt --all --check

echo "== clippy =="
cargo clippy --workspace --all-targets -- -D warnings

echo "== rust tests =="
cargo test --workspace

echo "== schema drift =="
pnpm run schema:check

echo "== drizzle parity =="
if [ "$full" -eq 1 ]; then
  CI=1 bash drizzle/verify.sh
else
  bash drizzle/verify.sh
fi

if [ "$full" -eq 1 ]; then
  echo "== database roundtrip (postgres + mysql) =="
  bash drizzle/verify-db.sh

  echo "== playground =="
  if [ "$refresh" -eq 1 ]; then
    bash drizzle/playground.sh --refresh
  else
    bash drizzle/playground.sh
  fi

  echo "== schema playground =="
  if [ "$refresh" -eq 1 ]; then
    cargo run --quiet --bin sql-builder -- playground schema
  else
    cargo run --quiet --bin sql-builder -- playground schema --check
  fi

  echo "== site =="
  pnpm run site:verify
else
  echo
  echo "skipped database roundtrip, playground, schema playground, site; rerun with --full"
fi
