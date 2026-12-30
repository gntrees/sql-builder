---
title: Generate a schema
summary: Introspect a PostgreSQL database with Prisma 7.10.1, emit the schema IR, then generate typed Lingua Tungga table modules.
section: Guides
order: 70
audience: developers setting up the schema pipeline
prerequisites:
  - a PostgreSQL database
  - Prisma 7.10.1 and its generator helper
  - the repository's Rust toolchain
stability: experimental
related:
  - title: Schema IR
    url: /docs/concepts/schema-ir/
  - title: CLI
    url: /docs/reference/cli/
---

The live database is the source of truth. The pipeline regenerates the Prisma mirror, then the IR, then the table modules.

## 1. Pin Prisma

Prisma's DMMF and generator helper are not semver-stable:

```sh
pnpm add -D prisma@7.10.1 @prisma/generator-helper@7.10.1
```

Prisma 7 reads the connection URL from `prisma.config.ts`. The schema file declares the datasource provider and schemas.

## 2. Introspect the database

```sh
pnpm exec prisma db pull --force
```

This overwrites `prisma/schema.prisma` from the database. Do not hand-edit it as the primary source.

## 3. Add the generator

After introspection, add the generator to `prisma/schema.prisma`:

```prisma
generator ltSchema {
  provider     = "node ./schema/prisma-generator.mjs"
  output       = "../schema"
  ignoreTables = "schema_migrations"
}
```

`ignoreTables` is a comma-separated list of SQL table names that must not become accessors. The repository uses it to keep dbmate's bookkeeping table out of the output.

Then run:

```sh
pnpm exec prisma generate
pnpm run schema:generate
```

The first command writes `schema/schema.json` and `schema/unsupported.json`. The second emits the `.lt` table packages into `drizzle/src/generated/`.

## 4. Handle unsupported columns

By default, a column whose database type has no LT mapping fails codegen and names the column. For fixture experiments, `pnpm run schema:generate:allow` emits an operatorless `UnsupportedColumn` instead. The committed `unsupported.json` is the baseline that keeps the gap visible.

## 5. Keep the generated tree current

```sh
pnpm run schema:check
```

This fails when the generated `.lt` would differ from the committed IR. In CI, the check runs after introspection and codegen, so a stale generated tree cannot merge quietly.

## Output

The emitted table module is a package with a typed struct, a table binding, and an `alias()` function:

```lt
schema_table_users :: package {
  schema { Column, Table } :: import
  schema_int { IntColumn } :: import
  schema_str { StrColumn } :: import
  schema_bool { BoolColumn } :: import

  export UsersTable :: struct {
    embed table_info: Table
    id: IntColumn
    name: StrColumn
    active: BoolColumn
  }

  export USERS: UsersTable :: UsersTable(...)
}
```

Generated packages use import v5 (`schema { Column, Table } :: import`) and import stdlib dependencies explicitly (`list { List } :: import "std"`, `json { Value } :: import "std"`).

Use the binding directly in a query:

```lt
example_query :: package {
  db { create } :: import
  dialect { postgres } :: import
  schema_table_users { USERS } :: import

  DB :: create(postgres())
  QUERY :: DB.select().fields([USERS.id]).from(USERS)
}
```

## Next

- [Schema codegen](/docs/concepts/codegen/) explains the generated files.
- [CLI](/docs/reference/cli/) lists the exact subcommands and flags.
