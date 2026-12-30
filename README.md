# sql-builder

A Drizzle-compatible SQL builder and schema codegen, sourced in
[Lingua Tungga](https://github.com/gntrees/gntrees-lingua-tungga).

One source emits TypeScript, Python, and Go. The emitted builders produce the
same SQL text and the same bound parameters as `drizzle-orm@0.44.4` for the same
input, and the parity suite fails the build when a byte differs.

Documentation: <https://sql-builder.gntrees.com>

## What is in the repository

| Path | What it is |
| --- | --- |
| `drizzle/src/**` | The SQL builder, written once in `.lt` and emitted per target |
| `schema/` | Prisma DMMF → `schema.json` (IR v3) → typed table modules |
| `crates/cli` | `sql-builder` CLI: `pin`, `build`, `schema`, `playground`, `parity` |
| `crates/schema` | Schema IR and codegen library |
| `crates/playground` | Static evidence renderers for the parity and schema galleries |
| `site/` | Public documentation site (Solid 2 + Vite 8 + Tailwind CSS v4, fully static) |
| `tools/` | Frozen Drizzle fixtures and the Node recorder (`tools/oracle/`) |
| `scripts/` | Local gate (`check.sh`) and two-phase release script |
| `engineering/` | Agent policy, audit units/reports, and release notes |

Generated output (`generated/drizzle/`, `*/playground/out/`) is never committed.

## Build and verify

First run `pnpm run lt:pin` once: it builds the pinned Lingua Tungga compiler
into `.lt/bin/lt`, which the CLI and the gate pick up automatically. The pin is
Lingua Tungga 0.17.3 at commit `c1505b3e2492647162f677173b6da31c9c094a6c`
(34 commits after tag `v0.17.3`, including import v5 and explicit `std`
packages).

```bash
pnpm run lt:pin            # build the pinned lt into .lt/bin/lt (scripts/lt-pin.sh)
./scripts/check.sh         # default: fmt, clippy, workspace tests, schema drift, drizzle parity
./scripts/check.sh --full  # adds database roundtrip, playgrounds, schema playground, site verify
./scripts/check.sh --refresh  # --full, but regenerates playground evidence
pnpm run verify:all        # alias for ./scripts/check.sh --full (needs Docker + Go)
pnpm run gates:fast        # alias for ./scripts/check.sh (default)
pnpm run hooks:install     # enable .githooks/pre-push, which runs scripts/check.sh
```

The default gate runs `cargo fmt --all --check`, `cargo clippy --workspace
--all-targets -- -D warnings`, `cargo test --workspace`, `pnpm run schema:check`,
and `pnpm run drizzle:verify`. `--full` adds `drizzle/verify-db.sh`,
`pnpm run playground`, the schema playground, and `pnpm run site:verify`, so it
needs Docker, Go, and Node.js 22.12+. `--refresh` is `--full` while regenerating
the committed playground evidence (`drizzle/playground/evidence.json` and
`usage.json`). The gate checks that the pinned `lt` compiler is available and
tells you to run `pnpm run lt:pin` if it is missing.

```bash
pnpm run drizzle:build     # emit TypeScript, Python, and Go
pnpm run drizzle:verify    # typecheck, vet, test all three targets, check parity
pnpm run schema:check      # IR drift check
pnpm run site:verify       # typecheck, build, and validate the docs site
```

`pnpm run drizzle:db` adds the Postgres and MySQL roundtrip and needs Docker.
`pnpm run verify:local` runs the drizzle verify, DB, and playground scripts.
Frozen oracle fixtures are re-recorded explicitly with `pnpm run
oracle:differential` or `pnpm run oracle:db`.

The Rust workspace commands remain available on their own:

```bash
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
```

## Development workflow

Every change lands through a pull request. Use a short branch prefix (`feat/`,
`fix/`, `docs/`, `chore/`, `ci/`; `experiment/` for spikes) and a PR title of
the form `area: sentence` (for example `schema:`, `drizzle:`, `playground:`,
`docs:`, `ci:`, `chore:`) — the title becomes the squashed commit message.

Every PR outside the docs/site/rules fast path needs a mandatory `sol-loop`
review before merge and, for code paths, a `CHANGELOG.md` entry under
`## Unreleased` (checked by `pr policy`). A PR is docs/site/rules-only when
every changed path is under `docs/**`, under `site/**`, under `.github/**`, or
is a `*.md` file anywhere. Those PRs are exempt from review and the local gate:
check the changed paths first and do not run `sol-loop` or `./scripts/check.sh`
for them, though all required checks still run; say so in the PR description. See
`engineering/agent-skills.md` for the full PR, review, and branch protection
rules, `engineering/release.md` for the two-phase release process, and
`engineering/audit/README.md` for code-audit units.

## Working on the docs site

The site toolchain uses Node.js 22.12+ and pnpm. The site is a static Solid 2
app built with Vite 8, Tailwind CSS v4 via `@tailwindcss/vite`,
`filesystem-routing` 0.5.0, `@solidjs/router` and `@solidjs/meta`, UI
primitives from `@ui-sdk`, `marked` + `highlight.js` for rendered Markdown,
`@fontsource-variable/geist` and `@fontsource-variable/outfit` fonts, and
`@solidjs/diagnostics`:

```bash
pnpm install                # installs the root and site workspaces
pnpm run site:dev          # Vite dev server with live content reload
pnpm run site:build        # prerender HTML, Markdown twins, llms.txt
```

Content lives in `site/content/**/*.md`. Every page is served twice: as HTML for
people and as `index.md` for agents, with `llms.txt` and `llms-full.txt` at the
root. The build fails if a page is missing either form.

The `/playground` page embeds the two static galleries. Locally they are
optional (`pnpm run playground`, `pnpm run schema:playground`); CI sets
`SITE_REQUIRE_PLAYGROUND=1` so a deploy without them fails.

## Publishing

The docs site is deployed by GitHub Actions. `.github/workflows/site.yml`
builds and verifies the site on every pull request and deploys the built output
to GitHub Pages on push to `main` (and on manual `workflow_dispatch`). The
production custom domain is `sql-builder.gntrees.com`, provided through a
generated `CNAME` file in `site/dist/client`. In the repository settings, Pages
must use **GitHub Actions** as its source and have `sql-builder.gntrees.com` set
as the custom domain.

The manual `gh-pages` flow still exists as a fallback. `pnpm run site:release`
emits the TypeScript port, rebuilds both galleries, runs `site:verify`, then
force-pushes `site/dist/client` to the standalone `gh-pages` branch;
`pnpm run site:deploy` publishes an already-built `site/dist/client`. That
fallback only works after switching the repository Pages source back from
GitHub Actions to the `gh-pages` branch (root), and the custom domain must point
there again.

Internal planning notes live under `docs/plans/`; agent, audit, and release
notes live under `engineering/`. None of them are published.

## Status

Pre-1.0 (`0.0.1`). The builder and the schema pipeline cover the cases in the
parity suite; the Python and Go targets are held to the same fixtures but have
fewer human users.

## License

MIT.
