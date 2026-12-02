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
- Manual/advisory: `database (postgres + mysql)` and `playground` are
  `workflow_dispatch` only; `ci` and `lt` are legacy manual gates.

## Gates

| Change | Run |
|---|---|
| Schema pipeline (`schema/**`) | `bun test schema/test` and `bun run schema:check` |
| Drizzle port (`lt-drizzle-v2/**`) | `bun run lt-drizzle-v2:verify` |
| Database roundtrip | `bun run lt-drizzle-v2:db` (needs Docker) |
| Playground / evidence | `bun run playground`, `bun run schema:playground` |
| Generator (`src/**`) | the matching `tests/*-parse.test.ts`; see `AGENTS.md` |
| Before a release | `bun run verify:local` |

Do not run `bun test tests/` for routine changes; the cross-language gate is
slow. `AGENTS.md` maps a change to the test file that covers it.

The LT compiler is pinned to v0.6.0 (`13fe9e6`). The scripts resolve
`.lt/bin/lt`, then a sibling `gntrees-lingua-tungga` checkout, then `lt` on
`PATH`.

Generated schema files are canonical codegen output, not `lt fmt` output. The
pinned v0.6.0 formatter and newer local builds disagree on line breaking, so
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
