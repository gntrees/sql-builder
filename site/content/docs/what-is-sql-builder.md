---
title: What is sql-builder
summary: A SQL builder and schema codegen with one source of truth, verified byte-for-byte against drizzle-orm 0.44.4 across three dialects and three target languages.
section: Introduction
order: 10
audience: developers evaluating or adopting the library
prerequisites:
  - basic TypeScript
  - familiarity with Drizzle or another SQL builder
stability: experimental
related:
  - title: Getting started
    url: /docs/getting-started/
  - title: Schema IR
    url: /docs/concepts/schema-ir/
  - title: Compatibility and limits
    url: /docs/compatibility/
---

`sql-builder` combines two related capabilities that happen at different stages:

1. **A SQL builder** with Drizzle-compatible query semantics and free-function APIs in its emitted host languages.
2. **A schema codegen** that turns a Prisma DMMF document into typed table modules.

Both are written once in [Lingua Tungga](https://github.com/gntrees/gntrees-lingua-tungga), a small statically typed language, and emitted as TypeScript, Python, and Go. The source uses Lingua Tungga import v5 with explicit `std` packages (`list { List } :: import "std"`, `json { Value } :: import "std"`) and is pinned to compiler 0.17.3 (commit `c1505b3e2492647162f677173b6da31c9c094a6c`, 34 commits after tag `v0.17.3`). The emitted builders produce the same SQL text and the same bound parameters as `drizzle-orm@0.44.4` for the same input.

That last sentence is the whole design constraint. It is not a compatibility claim in the marketing sense; it is a gate. If a query renders differently by one byte, the build fails.

## The two halves

| Half | Input | Output |
| --- | --- | --- |
| Schema codegen | Prisma DMMF, via `prisma db pull` | `schema.json` (IR v3), then `.lt` table modules |
| SQL builder | A query written against those tables | SQL text and a parameter list, per dialect |

`schema.json` is the canonical intermediate representation. It is deliberately smaller than Prisma's model: columns, defaults, indexes, enums, and foreign keys, with the naming rules codegen needs. Anything DMMF exposes that the IR cannot represent is recorded in `unsupported.json` instead of being silently dropped.

## Why a single source

Maintaining three implementations of a query builder means three places for a bug to live. Here the semantics live in `.lt`, and each emitter is a rendering of that semantics with the host language's conventions:

- TypeScript gets camelCase and `delete_` for reserved words.
- Python gets snake_case and `from_`.
- Go gets PascalCase and explicit error returns.

The naming differences are the point. The behaviour is not supposed to differ at all, and the parity suite is what keeps that honest.

## What "compatible" means here

Comparisons are made on the rendered SQL string plus the ordered parameter list, case by case, for Postgres, MySQL, and SQLite:

```lt
example :: package {
  db { create } :: import
  dialect { postgres } :: import
  schema_table_users { USERS } :: import
  select { build } :: import

  // Lingua Tungga source (fluent syntax; emitted host APIs use free functions)
  DB :: create(postgres())
  QUERY :: DB.select().fields([USERS.id]).from(USERS).where(USERS.id.eq(1))
  RESULT :: build(QUERY)
}
```

For Postgres this renders:

```sql
select "id" from "users" where "users"."id" = $1
```

with parameters `[1]`.

Two properties matter more than they look:

- **Parameters stay parameters.** Values are bound, never inlined, so the shape of the SQL does not depend on the data.
- **Dialect quirks are reproduced, not improved.** Identifier quoting, placeholder syntax, and column qualification follow Drizzle exactly, including the cases where its choice looks arbitrary.

> [!NOTE]
> Compatibility is with `drizzle-orm@0.44.4` specifically. Drizzle moves; this port pins a version and records its output as a fixture, so an upstream change shows up as a failing case rather than a quiet behavioural drift.

## How it is verified

Three layers, each with a different failure mode:

1. **Differential fixtures** — recorded Drizzle output for a fixed case set, hashed and checked in.
2. **Database roundtrip** — the same statements executed against Postgres and MySQL, compared on real rows.
3. **Static gallery** — every case rendered for all three targets and all three dialects, published as evidence.

The gallery is generated from the same fixtures the gates use, so it cannot describe a state the repository is not in.

## Runtime boundary

The builder returns SQL and an ordered list of bound parameters. It does not open a database
connection, execute queries, or return rows; your application supplies a driver and executes the
result. The project does not provide migrations.

## What this documentation covers

These pages document the public surface: the schema pipeline, the builder's concepts and operators, the CLI, and the known limits. Internal planning notes stay out of the published site.

- [Getting started](/docs/getting-started/) builds the emitted packages and runs a first query.
- [Concepts](/docs/concepts/schema-ir/) explains the schema IR, codegen, statement builders, and dialects.
- [Guides](/docs/guides/generate-schema/) covers schema generation, queries, joins, and DML.
- [Reference](/docs/reference/operators/) lists operators, schema types, CLI commands, and the evidence galleries.
- [Compatibility](/docs/compatibility/) states the runtime boundary and the differences from Drizzle.

## Status

The package is pre-1.0 (`0.0.1`). The builder and schema pipeline are feature complete for the cases in the parity suite; the emitted Python and Go packages are held to the same fixture set but have fewer human users.

> [!WARNING]
> Treat the API as stable enough to build against and not yet stable enough to freeze. Breaking changes before 1.0 are recorded in the changelog, and each one names the fixture that motivated it.
