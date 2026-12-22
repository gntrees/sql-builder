# Code audit units

`code-audit` audits **one unit per session**, in this order. The order is by the
cost of being wrong, not by directory order. Read this file before the first
reviewer round.

| # | Unit | Paths | Why it is risky | Covering gate |
|---|---|---|---|---|
| 1 | Schema IR pipeline | `crates/schema/src/**`, `schema/prisma-generator.mjs`, `schema/schema.json`, `schema/unsupported.json` | Wrong metadata is accepted silently and projects into every generated table and column. `crates/schema/` has the fewest upstream guards. | `cargo test -p sql-builder-schema` + `pnpm run schema:check` |
| 2 | SQL builder core | `drizzle/src/**` except `src/generated/**` | Wrong SQL, params, or dialect branch. The drizzle oracle pins common queries, not every operator or error path. | `pnpm run drizzle:verify` |
| 3 | Generated schema packages | `drizzle/src/generated/**` | Codegen output that `schema:check` accepts can still expose a wrong type, nullability, or relation to the builder. | `pnpm run schema:check` + `pnpm run drizzle:verify` |
| 4 | Harness and gates | `crates/cli/src/**`, `crates/playground/src/**`, `drizzle/verify.sh`, `drizzle/verify-db.sh`, `tools/oracle/**` | A harness that skips, compares the wrong side, or swallows a failure turns a red tree green. | run the gate the harness wraps |

Behavior pins (read them, do not audit them as the unit target): `crates/schema/tests/**`,
`schema/test/fixtures/**`, and `schema/playground/**` for unit 1; `drizzle/parity/*.fixtures.json`,
`drizzle/playground/**`, and `tools/oracle/**` for units 2, 3, and 4.

Out of scope unless the user asks: `node_modules/`, tool caches under `.lt/`,
and the historical plans in `docs/plans/`.

## Writing results

One report file per month: `engineering/audit/<YYYY-MM>.md`. Append one `## <unit>`
section per unit; never rewrite another unit's section. Record every finding,
including declined ones, with id, severity, `file:line`, one-line claim, and
status. Open a GitHub issue only for a `blocker`, and only after the user
agrees. Fixes are separate changes with their own PR.
