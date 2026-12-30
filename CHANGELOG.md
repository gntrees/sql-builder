# Changelog

## Unreleased

- Make the docs/site-only fast path explicit for agents (do not run `sol-loop` or the local gate when every changed path is under `docs/**` or `site/**`; required checks still run) and mark required-check workflow jobs `continue-on-error: true` like lingua-tungga so failures stop emailing while the check runs still block merge.
- Bump the Lingua Tungga pin to `c1505b3e2492647162f677173b6da31c9c094a6c` (0.17.3, 34 commits after tag `v0.17.3`) and migrate the drizzle port, schema codegen, playground cases, and live docs to import v5 with explicit `std` packages (`list`, `json`, `option`, `result`, `expect`, `utf8`); refresh the differential/playground/verification evidence, align the docs site stack with Lingua Tungga (Solid 2, Vite 8, Tailwind CSS v4 via `@tailwindcss/vite`, `filesystem-routing` 0.5.0, `@ui-sdk`, `marked` + `highlight.js`, Geist/Outfit variable fonts, `@solidjs/diagnostics`), and archive legacy plan docs with `-legacy-<date>` filenames.
- Bump the Lingua Tungga pin to `6035f662fbf74bbc9b6b89310b82b3219fb8e09a` for the verification toolchain and add the formal-verification pilot: 5 `export api` contracts plus 1 `verify.model` in `drizzle/src/verify_pilot.lt`, re-recorded differential oracle fixture, and gate evidence in `engineering/verify-pilot.md` (5/5 contracts `tested`, model `proven`, Tier 1 0.312s <60s, zero findings).
- Schedule the drizzle database roundtrip nightly (and keep `workflow_dispatch`) so the Postgres+MySQL baseline runs automatically.
- Exercise real application query shapes (filter/order/limit, aggregate, `group_by`/`having`, CTE, set operations, subquery) in the DB-backed schema integration suite and run the live Node integration tests from `drizzle/verify-db.sh`.
- Re-pin Lingua Tungga to 0.17.3 (`af5c4d3`): remove the 0.17.2 workarounds for relative entry paths and TypeScript `verbatimModuleSyntax` imports while keeping the generated API and evidence current.
- Pin Lingua Tungga to 0.17.2 (`9e6764d`): migrate the drizzle port, schema codegen, playground cases, oracle fixtures, and site demo to the current syntax and low-level types.
- Align the development workflow with lingua-tungga (`scripts/check.sh`, mandatory `sol-loop` review policy + `pr-policy`, `CHANGELOG.md`, two-phase release, GitHub Actions Pages deploy, `engineering/` docs).
