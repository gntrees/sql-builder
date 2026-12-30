---
title: Getting started
summary: Build the emitted packages from this repository, make a first query, and hand the SQL and parameters to your own driver.
section: Introduction
order: 20
audience: developers building against the generated packages
prerequisites:
  - a checkout of gntrees/sql-builder
  - Node.js 22.12 or newer, and Rust
  - a pinned Lingua Tungga compiler (`lt`) on PATH, or `LT_BIN`
stability: experimental
related:
  - title: What is sql-builder
    url: /docs/what-is-sql-builder/
  - title: First query
    url: /docs/guides/first-query/
---

The current pre-1.0 packages are emitted from this repository. They are not a separate published SDK, so start from a checkout.

## Build the packages

```sh
pnpm run drizzle:build
```

The build runs the pinned Lingua Tungga compiler and writes three packages:

```text
generated/drizzle/typescript
generated/drizzle/python
generated/drizzle/go
```

If the compiler is not on PATH, point `LT_BIN` at it. The build checks the compiler version against the repository's pin before emitting anything. The pin is Lingua Tungga 0.17.3 (commit `c1505b3e2492647162f677173b6da31c9c094a6c`, 34 commits after tag `v0.17.3`), using import v5 and explicit `std` packages.

## The smallest moving parts

The builder has no connection pool and no driver. It needs a dialect and a table, and it returns SQL plus an ordered parameter list.

```lt
example :: package {
  db { create } :: import
  dialect { postgres } :: import
  schema_table_users { USERS } :: import
  select { build } :: import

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

## Use the emitted TypeScript package

The emitted API uses free functions and the host language's naming conventions.

```ts
import { _lt_db_create as create, _lt_db_select as select } from "../generated/drizzle/typescript/src/db";
import { _lt_dialect_postgres as postgres } from "../generated/drizzle/typescript/src/dialect";
import { _lt_expr_eq as eq, _lt_expr_int as int } from "../generated/drizzle/typescript/src/expr";
import { _lt_schema_table_users_USERS as USERS } from "../generated/drizzle/typescript/src/generated/schema_table_users";
import { _lt_select_build as build, _lt_select_from as from, _lt_select_where as where } from "../generated/drizzle/typescript/src/select";

const db = create(postgres());
const query = where(from(select(db), USERS.tableInfo), eq(USERS.id.asExpr, int(1n)));
const result = build(query);

if (result.tag !== "ok") throw new Error(result.values[0].tag);
console.log(result.values[0].sql);
console.log(result.values[0].params);
```

Python and Go expose the same concepts with `snake_case` and `PascalCase` names, and Go returns errors explicitly.

## Run the result

Pass the rendered SQL and parameters to the database driver you already use. The builder does not open a connection, execute a statement, return rows, or manage transactions and migrations.

## Next

- [First query](/docs/guides/first-query/) explains the query pieces.
- [Schema IR](/docs/concepts/schema-ir/) explains where the tables come from.
- [Compatibility](/docs/compatibility/) lists the current limits.
