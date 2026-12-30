# Changelog

## Unreleased

- Bump the Lingua Tungga pin to `6035f662fbf74bbc9b6b89310b82b3219fb8e09a` for the verification toolchain and add the formal-verification pilot: 5 `export api` contracts plus 1 `verify.model` in `drizzle/src/verify_pilot.lt`, re-recorded differential oracle fixture, and gate evidence in `engineering/verify-pilot.md` (5/5 contracts `tested`, model `proven`, Tier 1 0.312s <60s, zero findings).
- Schedule the drizzle database roundtrip nightly (and keep `workflow_dispatch`) so the Postgres+MySQL baseline runs automatically.
- Exercise real application query shapes (filter/order/limit, aggregate, `group_by`/`having`, CTE, set operations, subquery) in the DB-backed schema integration suite and run the live Node integration tests from `drizzle/verify-db.sh`.
- Re-pin Lingua Tungga to 0.17.3 (`af5c4d3`): remove the 0.17.2 workarounds for relative entry paths and TypeScript `verbatimModuleSyntax` imports while keeping the generated API and evidence current.
- Pin Lingua Tungga to 0.17.2 (`9e6764d`): migrate the drizzle port, schema codegen, playground cases, oracle fixtures, and site demo to the current syntax and low-level types.
- Align the development workflow with lingua-tungga (`scripts/check.sh`, mandatory `sol-loop` review policy + `pr-policy`, `CHANGELOG.md`, two-phase release, GitHub Actions Pages deploy, `engineering/` docs).
