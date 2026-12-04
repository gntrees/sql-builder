# Oracle boundary

The gates are Rust. This directory keeps the Drizzle fixture recorder used to
re-record the frozen parity fixtures:

- `differential.ts` — the original differential cases; records expected/actual
  outcomes into `drizzle/parity/differential.fixtures.json`.
- `db.test.ts` + `schema-integration.test.ts` — the DB roundtrip suites; record
  every statement into `drizzle/parity/db.fixtures.json`.
- `db-record.ts`, `write-fixture.ts`, `write-db-fixture.ts` — recording helpers.

Re-record after an intentional `.lt` or generated-package change:

```sh
pnpm run oracle:differential
pnpm run oracle:db
```

Each fixture carries a SHA-256 of `generated/drizzle/typescript`; the Rust
checker rejects a stale fixture. Node and tsx run here only, never in a gate.
