---
title: Compatibility and limits
summary: What the SQL builder does, what it deliberately does not do, and where the emitted host APIs differ from Drizzle.
section: Operations
order: 150
audience: developers deciding whether the library fits
prerequisites:
  - basic TypeScript
  - familiarity with Drizzle
stability: experimental
related:
  - title: What is sql-builder
    url: /docs/what-is-sql-builder/
  - title: Dialects and parity
    url: /docs/concepts/dialects-and-parity/
---

The compatibility target is `drizzle-orm@0.44.4`, pinned. Parity means the rendered SQL string and the ordered parameter list match for the recorded cases.

## Runtime boundary

The builder returns:

```ts
{ sql: string; params: unknown[] }
```

It does not:

- open a database connection;
- execute queries or return rows;
- manage transactions;
- provide migrations or schema DDL;
- perform relational query loading;
- infer result types from the database.

Your application supplies the driver and executes the SQL. The project ships a query builder and a schema codegen, not a database client.

## Host API differences

| Area | Drizzle | This port |
| --- | --- | --- |
| Host API | method chains | free functions in emitted packages (`from_`, `delete_`) |
| Operators | `eq(column, value)` | column methods in LT source; free functions in hosts |
| Table metadata | table properties | `USERS.table_info.*` |
| Projection | object selection | `.fields([USERS.id])` |
| Multi-row insert | array of objects | `.values_many([[...]])` |
| `limit` / `offset` | parameters | parameters |

These differences come from Lingua Tungga's type system and receiver sugar. They are documented rather than hidden behind a second API.

## Source and stdlib boundary

The `.lt` source uses Lingua Tungga import v5: source-first specs (`pkg { Item } :: import`, `pkg { export Item } :: import`), contextual `as` aliases (`json { export Value as JSONValue, parse as parse_json }, utf8 { len as text_len } :: import "std"`), and a trailing dependency key. The standard library is explicit: `list`, `json`, `option`, `result`, `utf8`, `expect`, and the other packages are imported from `"std"`; there is no `value` prelude or wildcard import. Core types and syntax (`Option`, `Result`, `Bool`, `Utf8`, `Some`, `None`, `Ok`, `Err`, operators, interpolation) stay implicit. Destructuring aliases also use `as` (`Point { x as horizontal, y } :: p`); `match` patterns keep `field: pattern`.

Receiver sugar is import-gated: `xs.map(...)` requires the `list` package and `s.len()` requires `utf8`. The repository pins Lingua Tungga 0.17.3 (commit `c1505b3e2492647162f677173b6da31c9c094a6c`, 34 commits after tag `v0.17.3`).

## Schema boundary

The IR models tables, columns, primary keys, indexes, enums, and foreign keys. It does not model check constraints, view definitions, partial-index predicates, row-level security, or exact native types. Those gaps are recorded in `unsupported.json` when they affect codegen.

A column type without an LT mapping fails codegen by default. `--allow-unsupported` produces an operatorless `UnsupportedColumn`, which is explicit but not queryable.

## Status

The package is pre-1.0 (`0.0.1`). The builder and schema pipeline are feature-complete for the cases in the parity suite. The emitted Python and Go packages are held to the same fixture set but have fewer human users than TypeScript.

Breaking changes before 1.0 are recorded in the [changelog](/docs/changelog/), and each one should name the fixture that motivated it.

## What to check before adopting

- Does your schema fit the IR boundary?
- Does your driver accept ordered parameters in the dialect you selected?
- Do you need transactions or relational loading? If so, this library is only the query layer.
- Is pinning `drizzle-orm@0.44.4` acceptable for your compatibility window?
