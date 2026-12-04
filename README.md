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
| `site/` | Public documentation site (Vite + Solid 2, fully static) |
| `tools/oracle` | Frozen Drizzle fixtures and the Node recorder |

Generated output (`generated/drizzle/`, `*/playground/out/`) is never committed.

## Build and verify

First run `pnpm run lt:pin` once: it builds the pinned Lingua Tungga compiler
into `.lt/bin/lt`, which the CLI and the gates pick up automatically.

```bash
pnpm run lt:pin            # build the pinned lt into .lt/bin/lt
pnpm run verify:all        # every CI gate locally (needs Docker + Go)
pnpm run gates:fast        # pre-push subset: fmt, schema drift, parity
pnpm run hooks:install     # enable the pre-push hook
```

```bash
pnpm run drizzle:build     # emit TypeScript, Python, and Go
pnpm run drizzle:verify    # typecheck, vet, test all three targets, check parity
pnpm run schema:check      # IR drift check
pnpm run site:verify       # typecheck, build, and validate the docs site
```

`pnpm run drizzle:db` adds the Postgres and MySQL roundtrip and needs Docker.
`pnpm run verify:local` runs the local gates end to end.

The Rust workspace is checked separately:

```bash
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
```

## Working on the docs site

The site toolchain uses Node.js 22.12+ and pnpm:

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

GitHub Pages serves the `gh-pages` branch, which is not compiled by GitHub.
Publish from a machine with the full toolchain:

```bash
pnpm run site:release
```

That emits the TypeScript port, rebuilds both galleries, runs `site:verify`,
then force-pushes `site/dist/client` to `gh-pages`. To publish an already-built
`site/dist/client`, run `pnpm run site:deploy`. The branch is standalone: its
history records deployments, and `main` stays free of build output.

In the repository settings, Pages must point at the `gh-pages` branch (root),
and the custom domain `sql-builder.gntrees.com` must be set there.

Internal planning and audit notes live under `docs/` and are not published.

## Status

Pre-1.0 (`0.0.1`). The builder and the schema pipeline cover the cases in the
parity suite; the Python and Go targets are held to the same fixtures but have
fewer human users.

## License

MIT.
