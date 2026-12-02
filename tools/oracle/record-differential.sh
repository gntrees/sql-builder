#!/usr/bin/env bash
# Re-record the frozen differential oracle against drizzle-orm.
# Run after an intentional `.lt`/generated-package change. Bun is used only by
# this oracle boundary; the gates run the Rust checker.
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$root"

cargo run --quiet --bin sql-builder -- build

records="$(mktemp)"
trap 'rm -f "$records"' EXIT

RECORD_ORACLE=1 RECORD_ORACLE_PATH="$records" bun tools/oracle/differential.ts
RECORDS="$records" bun tools/oracle/write-fixture.ts
