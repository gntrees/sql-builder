# Pilot findings

## 2026-12-22 — Lingua Tungga 0.17.3 baseline

The `gntrees/sql-builder` pilot is pinned to Lingua Tungga 0.17.3
(`af5c4d3`). The manual Postgres + MySQL baseline run passed (`parity` and
`database (postgres + mysql)`).

### Real-query DB scenarios

Added to `tools/oracle/schema-integration.test.ts` against the migrated
application schema:

- active-adult filter with ordering and limit;
- aggregate count with an alias;
- `group_by`/`having` aggregate over active status;
- CTE (`with ... as (...)`) filtering active users;
- set operations (`union`, `intersect`, `except`);
- subquery (`IN (SELECT ...)`) filtering by a related post;
- existing join/alias, nullable, insert/update/delete, and returning coverage
  remains.

`drizzle/verify-db.sh` now runs the live Node DB integration suites after the
frozen statement replay, so the manual and nightly DB workflows exercise the
generated schema packages against real Postgres and MySQL, not only the
recorded fixture.

### Findings

- No new language gap was exposed by these real query shapes: filters, joins,
  aggregates, subqueries, DML, aliases, and nullable assignments fit the
  current 0.17.3 surface.
- Compiler friction found during the re-pin was fixed in 0.17.3: relative entry
  paths (#208) and TypeScript type-only imports with `verbatimModuleSyntax`
  (#207).
- Feature freeze stays in effect. Manual `equals` override and external schema
  codegen remain unshipped candidates without pilot-blocking evidence.
