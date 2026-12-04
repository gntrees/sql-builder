---
title: First query
summary: Build a select, bind a value, render SQL, and execute it with your own driver.
section: Guides
order: 80
audience: developers making their first query
prerequisites:
  - generated table modules
  - a database driver
stability: experimental
related:
  - title: SQL builder
    url: /docs/concepts/sql-builder/
  - title: Operators
    url: /docs/reference/operators/
---

This guide builds one query and follows it from Lingua Tungga source to a driver call.

## The query

```lt
let d = create(postgres())
let q = d.select()
  .fields([users.id, users.name])
  .from(users)
  .where(users.active.eq(true))
  .order_by([users.name.asc()])
  .limit(10)
build(q)
```

`d.select()` creates a `Select`. `fields` chooses the projection, `from` supplies the table, `where` adds an expression, and `order_by`/`limit` shape the result.

## The rendered statement

```sql
select "users"."id", "users"."name" from "users"
where "users"."active" = $1
order by "users"."name" asc limit $2
```

```text
params: [true, 10]
```

The values are parameters, not text in the SQL. The ordered parameter list is part of the result.

## In an emitted host package

The source API is fluent because Lingua Tungga supports receiver sugar. The emitted TypeScript package uses free functions:

```ts
import { create, select } from "../generated/drizzle/typescript/src/db";
import { postgres } from "../generated/drizzle/typescript/src/dialect";
import { asc, bool, eq } from "../generated/drizzle/typescript/src/expr";
import { users } from "../generated/drizzle/typescript/src/generated/schema_table_users";
import { build, fields, from, limit, orderBy, where } from "../generated/drizzle/typescript/src/select";
import { LList } from "$rt";

const db = create(postgres());
let q = from(select(db), users.tableInfo);
q = fields(q, new LList([users.id.asExpr, users.name.asExpr]));
q = where(q, eq(users.active.asExpr, bool(true)));
q = orderBy(q, new LList([asc(users.name.asExpr)]));
q = limit(q, 10n);

const result = build(q);
if (result.tag !== "ok") throw new Error(result.values[0].tag);

const { sql, params } = result.values[0];
```

Python uses `snake_case` (`from_`, `order_by`) and Go uses `PascalCase` (`From`, `OrderBy`) with explicit error returns. The generated package is the source of truth for exact names.

## Execute it

```ts
const rows = await driver.query(sql, params);
```

The builder stops at `{ sql, params }`. It does not know your driver, connection, or transaction.

## Next

- [Joins and relations](/docs/guides/joins-and-relations/) adds a second table.
- [DML and returning](/docs/guides/dml-and-returning/) covers writes.
