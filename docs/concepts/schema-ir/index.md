---
title: Schema IR
summary: The database becomes a Prisma schema, Prisma emits a DMMF document, and sql-builder records a small deterministic schema.json before generating any code.
section: Concepts
order: 30
audience: developers running the schema pipeline
prerequisites:
  - a PostgreSQL database
  - Prisma 7.10.1
stability: experimental
related:
  - title: Schema codegen
    url: /docs/concepts/codegen/
  - title: Generate a schema
    url: /docs/guides/generate-schema/
---

The schema pipeline starts at the live database. `schema.prisma` is a generated mirror, not the source of truth.

```text
PostgreSQL
  -> prisma db pull --force
  -> prisma/schema.prisma
  -> prisma generate
  -> schema/schema.json + schema/unsupported.json
  -> sql-builder schema generate
  -> generated .lt table modules
```

## Two artifacts

| File | Purpose |
| --- | --- |
| `schema/schema.json` | The canonical, versioned IR. Codegen reads only this file. |
| `schema/unsupported.json` | Features that were seen but cannot be represented. It is a report, not a silent drop. |

Both files are committed. `schema:check` fails when the generated `.lt` no longer matches the committed IR.

## What the IR holds

The IR keeps the parts codegen needs and deliberately omits the rest:

- tables, including the accessor name, SQL name, and database schema;
- columns, with accessor name, SQL name, type, native type, nullability, unique flag, and default;
- primary keys and indexes;
- enums;
- foreign keys, including composite keys.

The top level records `version: 3`, the generator, the dialect, and the Prisma version. The IR is deterministic: no timestamps, stable ordering, and `version` changes only when the shape or meaning changes.

`name` is the accessor used in Lingua Tungga. `dbName` is the name written to SQL. Keeping both lets the accessor stay a valid identifier without changing the database object.

## What is left out

DMMF exposes more than the IR models. Check constraints, view definitions, partial-index predicates, row-level security, and some native types are not represented. When a column type has no mapping, codegen fails with a list of offending columns; `--allow-unsupported` emits an operatorless `UnsupportedColumn` instead.

That boundary is intentional. A smaller IR is easier to verify, and `unsupported.json` makes the gap visible.

## Next

- [Schema codegen](/docs/concepts/codegen/) shows what is generated from the IR.
- [Schema types](/docs/reference/schema-types/) maps database types to generated column types.
