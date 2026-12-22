#!/usr/bin/env bash
# Re-record the frozen differential oracle against drizzle-orm.
# Run after an intentional `.lt`/generated-package change. Node and tsx are used
# only by this oracle boundary; the gates run the Rust checker.
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$root"

cargo run --quiet --bin sql-builder -- build

# The generated TS package relies on its own tsconfig (no verbatimModuleSyntax)
# so tsx elides type-only imports from the emitted runtime.
export TSX_TSCONFIG_PATH="$root/generated/drizzle/typescript/tsconfig.json"

records="$(mktemp)"
trap 'rm -f "$records"' EXIT

RECORD_ORACLE=1 RECORD_ORACLE_PATH="$records" node --import tsx tools/oracle/differential.ts
RECORDS="$records" node --import tsx tools/oracle/write-fixture.ts
