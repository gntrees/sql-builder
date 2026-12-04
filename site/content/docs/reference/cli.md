---
title: CLI
summary: The sql-builder command surface for pinning the compiler, emitting target packages, schema codegen, playgrounds, and parity gates.
section: Reference
order: 130
audience: developers running the repository gates
prerequisites:
  - Rust toolchain
  - Lingua Tungga compiler available to the CLI
stability: experimental
related:
  - title: Generate a schema
    url: /docs/guides/generate-schema/
  - title: Dialects and parity
    url: /docs/concepts/dialects-and-parity/
---

The binary is `sql-builder`. The repository scripts wrap the common calls, but the subcommands are public.

## Top-level commands

| Command | Purpose |
| --- | --- |
| `sql-builder pin` | Verify the pinned `lt` compiler. |
| `sql-builder pin --write` | Record the current compiler instead of verifying it. |
| `sql-builder build` | Emit the TypeScript, Python, and Go packages from `drizzle/src/index.lt`. |

`build` writes to `generated/drizzle/{typescript,python,go}` and formats the Go output when `gofmt` is available.

## Schema

```sh
sql-builder schema generate [options]
sql-builder schema check [options]
sql-builder schema from-dmmf --dmmf <file> --prisma-version <version> [options]
```

| Option | Meaning |
| --- | --- |
| `--schema <file>` | IR path, default `schema/schema.json` |
| `--unsupported <file>` | Unsupported report path |
| `--out <dir>` | Generated output, default `drizzle/src/generated` |
| `--allow-unsupported` | Emit `UnsupportedColumn` instead of failing |

`generate` writes the table modules. `check` fails when the generated tree is stale. `from-dmmf` converts a Prisma DMMF JSON document into `schema.json` and `unsupported.json`; it accepts `--ignore-tables` as a comma-separated list.

## Playground

```sh
sql-builder playground schema [--update] [--check]
sql-builder playground drizzle
```

`schema` renders the DMMF → IR → LT gallery and can rewrite or verify the committed snapshots. `drizzle` stages the port cases, runs them across targets, and renders the parity gallery.

## Parity

```sh
sql-builder parity differential
sql-builder parity db
```

`differential` checks the frozen Drizzle fixture against the generated TypeScript package. `db` replays the frozen statements against Postgres and MySQL; it needs the test databases from `docker-compose.test.yml`.

## Repository scripts

| Script | Command |
| --- | --- |
| `pnpm run drizzle:build` | Emit all three packages |
| `pnpm run drizzle:verify` | Typecheck, test, and parity |
| `pnpm run schema:generate` | Generate table modules from IR |
| `pnpm run schema:check` | Fail on generated-tree drift |
| `pnpm run playground` | Build the Drizzle gallery |
| `pnpm run schema:playground` | Build and check the schema gallery |
| `pnpm run site:verify` | Typecheck, build, and verify the docs site |

`drizzle:db` and `verify:local` add the database roundtrip and require Docker.

## Next

- [Dialects and parity](/docs/concepts/dialects-and-parity/) explains the fence around the oracle.
- [Compatibility](/docs/compatibility/) records what the builder does not do.
