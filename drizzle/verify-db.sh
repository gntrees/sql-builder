#!/usr/bin/env bash
# Roundtrip gate for the v3 port: start Postgres + MySQL, apply the fixture
# DDL, and run the SQL the port generates against the real servers.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

cargo run --quiet --bin sql-builder -- build

cleanup() {
  docker compose -f docker-compose.test.yml down -v >/dev/null 2>&1 || true
}
trap cleanup EXIT

docker compose -f docker-compose.test.yml up -d --wait postgres mysql
docker compose -f docker-compose.test.yml run --rm migrate-postgres >/dev/null
docker compose -f docker-compose.test.yml run --rm migrate-mysql >/dev/null
cargo run --quiet --bin sql-builder -- parity db

echo "== node integration (schema + db) =="
DB_TESTS=1 node --import tsx --test --test-concurrency=1 \
  tools/oracle/schema-integration.test.ts \
  tools/oracle/db.test.ts
