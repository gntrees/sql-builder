#!/usr/bin/env bash
# Re-record the frozen DB roundtrip oracle. Runs the Node DB tests against
# Postgres/MySQL, records every statement, and pins the fixture to the
# generated package hash. Node and tsx are used only at this oracle boundary.
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$root"

cargo run --quiet --bin sql-builder -- build

# The generated TS package relies on its own tsconfig (no verbatimModuleSyntax)
# so tsx elides type-only imports from the emitted runtime.
export TSX_TSCONFIG_PATH="$root/generated/drizzle/typescript/tsconfig.json"

docker compose -f docker-compose.test.yml up -d --wait postgres mysql
pnpm run db:migrate

pg="$(mktemp)"
my="$(mktemp)"
trap 'rm -f "$pg" "$my"' EXIT

DB_TESTS=1 RECORD_DB=1 RECORD_DB_PATH="$pg" node --import tsx --test ./tools/oracle/db.test.ts
DB_TESTS=1 RECORD_DB=1 RECORD_DB_PATH="$my" node --import tsx --test ./tools/oracle/schema-integration.test.ts
RECORDS="$pg,$my" node --import tsx tools/oracle/write-db-fixture.ts
