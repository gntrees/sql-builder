# Agent skills & PR flow

Repo profile for the global agent skills (`file-pr`, `babysit-pr`,
`code-audit`). Update this file when triggers, required checks, or gates change.

## Branches and pull requests

- Every change lands through a pull request. `main` requires a PR, linear
  history, and squash merge; branches are deleted on merge.
- Branch prefixes: `feat/`, `fix/`, `docs/`, `chore/`, `ci/`. Keep
  `experiment/` for spikes that may not land.
- The PR title becomes the squashed commit message: `area: sentence`, with a
  lowercase area. Existing areas: `schema:`, `playground:`, `drizzle-v3:`,
  `docs:`, `ci:`, `chore:`.
- Required checks: `schema` and `parity`. Both workflows run on every pull
  request, including docs-only changes, so neither check can stay "Expected".
  They detect touched paths inside the job and skip their heavy steps when
  nothing relevant changed, so a docs-only PR stays green in seconds.
- Manual/advisory: `database (postgres + mysql)`, `playground`, and the
  `rust` workspace check (`fmt`/`clippy`/`test`). `site` and `rust` are
  path-filtered on pull requests.
- The gates never run npm, yarn, or Bun. The oracle boundary
  (`tools/oracle/**`) and Prisma (`prisma.config.ts`,
  `schema/prisma-generator.mjs`) run on Node.

## Gates

| Change | Run |
|---|---|
| Schema pipeline (`crates/schema/**`, `schema/schema.json`) | `cargo test -p sql-builder-schema` and `pnpm run schema:check` |
| Drizzle port (`drizzle/**`) | `pnpm run drizzle:verify` |
| Database roundtrip | `pnpm run drizzle:db` (needs Docker) |
| Playground / evidence | `pnpm run playground`, `pnpm run schema:playground` |
| Rust workspace (`crates/**`) | `cargo fmt --all --check`, `cargo clippy --workspace --all-targets -- -D warnings`, `cargo test --workspace` |
| Public site (`site/**`) | `pnpm run site:verify` (Node.js 22.12+) |
| Frozen oracle refresh | `pnpm run oracle:differential`, `pnpm run oracle:db` (Node + tsx, oracle boundary only) |
| Before a release | `pnpm run verify:all` |
| Before a push | `pnpm run gates:fast` (or `pnpm run hooks:install`) |

`pnpm run lt:pin` builds the compiler pin into `.lt/bin/lt`; run it once per
checkout (or after the pin changes). `verify:all` expects Docker and Go.

The LT compiler is pinned to v0.12.0 (`37534c4`). The Rust CLI resolves
`LT_BIN`, then `lt` on `PATH`, then `.lt/bin/lt`, then a sibling
`gntrees-lingua-tungga` checkout.

Generated schema files are canonical codegen output, not `lt fmt` output. The
pinned v0.12.0 formatter and newer local builds disagree on line breaking, so
the gate compares codegen output byte-for-byte instead of formatting it.

## Code audit

`code-audit` reads `docs/audit/README.md` for the unit order, runs that unit's
covering gate, and appends findings to `docs/audit/<YYYY-MM>.md`. It is a
reading of unchanged code, not a substitute for the gates above. Audit sessions
record findings; fixes are separate changes with their own PR.

## Skills used here

`file-pr`, `babysit-pr`, `leaving-pr-comments`, `sol-loop` (diff review),
`code-audit` (unchanged code), plus `grilling` and `research` while scoping.
Skills live in `~/.agents/skills/`; this file is the repo-specific profile they
read.
