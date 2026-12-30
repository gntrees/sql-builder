#!/usr/bin/env bash
# Gate for the drizzle port on Lingua Tungga v2: emit, native checkers,
# differential. The database roundtrip lives in verify-db.sh.
#
# Compiler pin: 0.17.3 (`c1505b3e2492647162f677173b6da31c9c094a6c`), see docs/plans/drizzle-port-v3.md (V1).
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

out="generated/drizzle"

cargo run --quiet --bin sql-builder -- build

echo "== typescript =="
if [ -x node_modules/.bin/tsc ]; then
  node_modules/.bin/tsc --noEmit -p "$out/typescript/tsconfig.json"
else
  pnpm --package=typescript@5.9.3 dlx tsc --noEmit -p "$out/typescript/tsconfig.json"
fi

echo "== python =="
if [ ! -x .lt/venv/bin/python ]; then
  python3 -m venv .lt/venv
fi
.lt/venv/bin/pip -q install mypy pytest
.lt/venv/bin/python -m mypy --strict "$out/python"

echo "== go =="
if command -v go >/dev/null 2>&1; then
  ( cd "$out/go" && go vet ./... && go test ./... )
elif [ -n "${CI:-}" ]; then
  echo "go not found on PATH" >&2
  exit 1
else
  echo "warning: go not found; skipping the Go gate locally" >&2
fi

echo "== lt test (emit all targets, run TypeScript) =="
lt_bin="${LT_BIN:-}"
if [ -z "$lt_bin" ]; then
  lt_bin="$(command -v lt || true)"
fi
if [ -z "$lt_bin" ] && [ -x .lt/bin/lt ]; then
  lt_bin="$root/.lt/bin/lt"
fi
if [ -z "$lt_bin" ]; then
  echo "lt not found: run 'pnpm run lt:pin', or put it on PATH / set LT_BIN" >&2
  exit 1
fi
rm -rf .lt/test-drizzle
"$lt_bin" test -t ts drizzle/src/sql_test.lt drizzle/src/api_test.lt --out .lt/test-drizzle >/dev/null
"$lt_bin" test -t py drizzle/src/sql_test.lt drizzle/src/api_test.lt --out .lt/test-drizzle >/dev/null
"$lt_bin" test -t go drizzle/src/sql_test.lt drizzle/src/api_test.lt --out .lt/test-drizzle >/dev/null
(
  cd .lt/test-drizzle/ts
  pnpm install --allow-build=esbuild --reporter=silent >/dev/null
  pnpm exec vitest run >/dev/null
)
(
  cd .lt/test-drizzle/py
  "$root/.lt/venv/bin/python" -m pytest -q >/dev/null
)
if command -v go >/dev/null 2>&1; then
  ( cd .lt/test-drizzle/go && go test ./... >/dev/null )
fi

echo "== verify pilot =="
"$lt_bin" verify --strict --level all --solver builtin --seeds 100 drizzle/src/verify_pilot.lt >/dev/null

echo "== differential (drizzle vs .lt v3) =="
cargo run --quiet --bin sql-builder -- parity differential
