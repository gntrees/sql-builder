---
title: SQL builder
summary: Db is a pure query factory. Select, Insert, Update, and Delete build an expression tree, and build() renders SQL plus ordered parameters.
section: Concepts
order: 50
audience: developers writing queries
prerequisites:
  - generated table modules
  - basic SQL and Drizzle familiarity
stability: experimental
related:
  - title: First query
    url: /docs/guides/first-query/
  - title: DML and returning
    url: /docs/guides/dml-and-returning/
  - title: Operators
    url: /docs/reference/operators/
---

`Db` is a pure factory. It carries a dialect, not a connection.

```lt
example_query :: package {
  db { create } :: import
  dialect { postgres } :: import
  schema_table_users { USERS } :: import
  select { build } :: import

  DB :: create(postgres())
  QUERY :: DB.select().fields([USERS.id]).from(USERS).where(USERS.id.eq(1))
  RESULT :: build(QUERY)
}
```

The fluent chain is Lingua Tungga source syntax. The emitted TypeScript, Python, and Go packages expose free functions instead, because the LT receiver sugar is not emitted as a method.

## The four statement builders

| Builder | Entry | Main operations |
| --- | --- | --- |
| `Select` | `db.select()` | fields, from, joins, where, group by, having, order by, limit, offset, distinct, CTE, set operations |
| `Insert` | `db.insert(table)` | values, values_many, conflict handling, returning |
| `Update` | `db.update(table)` | set, where, returning |
| `Delete` | `db.delete(table)` | where, returning |

Each builder has `build()` and returns a result with the rendered SQL or a build error. `build()` never touches a database.

## Expression tree

Columns, literals, operators, and aggregates all produce `Expr`. Raw SQL is a separate `Sql` chunk. That separation is what lets the builder decide how to qualify a column, when to bind a value, and where to place a placeholder.

Values are bound, not inlined. `USERS.id.eq(1)` renders `"users"."id" = $1` with parameter `1`; the SQL text does not change when the value changes.

Imports use Lingua Tungga import v5. Stdlib types and helpers are explicit from `"std"` (`list { List } :: import "std"`, `json { Value } :: import "std"`, `utf8` for text receivers), while core `Option` and `Result` stay implicit.

## Host naming

The same concept has host-language names:

- TypeScript: camelCase, with `delete_` where `delete` is reserved.
- Python: snake_case, with `from_` where `from` is reserved.
- Go: PascalCase and explicit error returns.

The naming differences are intentional. The query semantics are shared.

## What it is not

The builder does not provide a driver, relational query loading, transactions, migrations, or type-level inference. It produces a statement and its parameters; your application decides how to execute it.

## Next

- [Dialects and parity](/docs/concepts/dialects-and-parity/) explains placeholder and quoting behavior.
- [Joins and relations](/docs/guides/joins-and-relations/) shows relation bindings and aliases.
