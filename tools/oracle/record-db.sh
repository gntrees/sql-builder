#!/usr/bin/env bash
# Re-record the frozen DB roundtrip oracle. Runs the Bun DB tests against
# Postgres/MySQL, records every statement, and pins the fixture to the
# generated package hash. Bun is used only at this oracle boundary.
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$root"

cargo run --quiet --bin sql-builder -- build

docker compose -f docker-compose.test.yml up -d --wait postgres mysql
bun run db:migrate

pg="$(mktemp)"
my="$(mktemp)"
trap 'rm -f "$pg" "$my"' EXIT

DB_TESTS=1 RECORD_DB=1 RECORD_DB_PATH="$pg" bun test ./tools/oracle/db.test.ts
DB_TESTS=1 RECORD_DB=1 RECORD_DB_PATH="$my" bun test ./tools/oracle/schema-integration.test.ts
RECORDS="$pg,$my" bun tools/oracle/write-db-fixture.ts
