# Code audit units

`code-audit` audits **one unit per session**, in this order. The order is by the
cost of being wrong, not by directory order. Read this file before the first
reviewer round.

| # | Unit | Paths | Why it is risky | Covering gate |
|---|---|---|---|---|
| 1 | Schema IR pipeline | `schema/dmmf.ts`, `schema/types.ts`, `schema/naming.ts`, `schema/emit-lt.ts`, `schema/codegen.ts`, `schema/prisma-generator.mjs`, `schema/schema.json`, `schema/unsupported.json` | Wrong metadata is accepted silently and projects into every generated table and column. `schema/` has the fewest upstream guards. | `bun test schema/test` + `bun run schema:check` |
| 2 | SQL builder core | `lt-drizzle-v2/src/**` except `src/generated/**` | Wrong SQL, params, or dialect branch. The drizzle oracle pins common queries, not every operator or error path. | `bun run lt-drizzle-v2:verify` |
| 3 | Generated schema packages | `lt-drizzle-v2/src/generated/**` | Codegen output that `schema:check` accepts can still expose a wrong type, nullability, or relation to the builder. | `bun run schema:check` + `bun run lt-drizzle-v2:verify` |
| 4 | Cross-language body parser | `src/parse-body.ts`, `src/generate.ts`, `src/sql-builder.project.ts` | Feeds every language target and is the least-touched path. A parse bug changes generated hosts, not the LT source. | `bun test tests/parse.test.ts tests/parse-c.test.ts` |
| 5 | Harness and gates | `lt-drizzle-v2/verify.sh`, `lt-drizzle-v2/verify-db.sh`, `lt-drizzle-v2/build.sh`, `lt-drizzle-v2/playground/build.ts`, `schema/playground/**`, `tests/compile-helper.ts`, `tests/parse-c-result.ts` | A harness that skips, compares the wrong side, or swallows a failure turns a red tree green. | run the gate the harness wraps |

Behavior pins (read them, do not audit them as the unit target): `schema/test/**`
and `schema/playground/**` for unit 1; `lt-drizzle-v2/parity/**` and
`lt-drizzle-v2/playground/**` for units 2 and 3; `tests/*-parse.test.ts` for
unit 4.

Out of scope unless the user asks: `lt/` (legacy v1, manual workflow),
`generated/` (legacy generator output), `node_modules/`, and tool caches under
`.lt/`.

## Writing results

One report file per month: `docs/audit/<YYYY-MM>.md`. Append one `## <unit>`
section per unit; never rewrite another unit's section. Record every finding,
including declined ones, with id, severity, `file:line`, one-line claim, and
status. Open a GitHub issue only for a `blocker`, and only after the user
agrees. Fixes are separate changes with their own PR.
