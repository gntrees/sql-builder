---
title: Operators
summary: Column operators by generated type, plus the free expression combinators used for joins, subqueries, and aggregates.
section: Reference
order: 110
audience: developers looking up a specific operator
prerequisites:
  - generated table modules
stability: experimental
related:
  - title: SQL builder
    url: /docs/concepts/sql-builder/
  - title: Schema types
    url: /docs/reference/schema-types/
---

In Lingua Tungga source, operators are methods on typed columns:

```lt
USERS.id.eq(1)
USERS.name.ilike("%ana%")
USERS.age.is_null()
POSTS.user_id.eq_col(USERS.id)
```

These fragments assume the generated table packages and `select`/`expr` packages are imported. Imports use import v5 (`schema_table_users { USERS } :: import`, `schema_relations { POSTS_USERS } :: import`), and stdlib packages are explicit (`list { List } :: import "std"`, `json { Value } :: import "std"`, `utf8` for text receivers, `expect` in tests).

The emitted host packages expose free functions with the host's naming style.

## Every column type

| Operator | Meaning |
| --- | --- |
| `eq(v)` | `=` |
| `ne(v)` | `<>` |
| `is_distinct_from(v)` / `is_not_distinct_from(v)` | null-safe comparison |
| `is_null()` / `is_not_null()` | null predicate |
| `asc()` / `desc()` | ordering expression |
| `as_alias(name)` | projection alias |
| `eq_col(other)` / `ne_col(other)` | column-to-column comparison |

## Ordered columns

`IntColumn`, `FloatColumn`, `DecimalColumn`, `UuidColumn`, `TemporalColumn`, and their nullable variants add:

`gt`, `gte`, `lt`, `lte`, `in_list`, `not_in_list`, `between`, `not_between`.

## Strings

`StrColumn` and `NullableStrColumn` add:

`like`, `not_like`, `ilike`, `not_ilike`.

An `ilike` is dialect-sensitive; the rendered SQL follows the selected dialect.

## Booleans

`BoolColumn` supports equality, null predicates, distinctness, ordering, and column comparison. It does not expose range operators.

## Enums

Enum columns support `eq`, `ne`, `is_distinct_from`, `is_not_distinct_from`, `in_list`, `not_in_list`, `is_null`, `is_not_null`, and `as_alias`. Values are enum variants, and the generated `*_value()` helper maps them to their database strings.

## Free expression combinators

Use these when the left side is already an `Expr`, not a typed column:

| Function | Result |
| --- | --- |
| `and([...])` / `or([...])` / `not(expr)` | boolean composition |
| `eq`, `ne`, `gt`, `gte`, `lt`, `lte` | comparisons between expressions |
| `is_distinct_from`, `is_not_distinct_from` | null-safe comparisons |
| `like`, `not_like`, `ilike`, `not_ilike` | text matching |
| `in_list`, `not_in_list`, `between`, `not_between` | list and range predicates |
| `is_null`, `is_not_null` | null predicates |
| `raw(text)`, `raw_sql(sql)` | escape hatch |
| `param(value)`, `int`, `number`, `str`, `bool`, `null_value` | literals |
| `exists(query)`, `not_exists(query)`, `in_subquery(expr, query)` | subqueries |
| `count`, `count_all`, `sum`, `avg`, `min`, `max` | aggregates |
| `asc`, `desc`, `as_alias` | ordering and projection |

## Naming in emitted packages

The generated packages follow each host's conventions:

- TypeScript: `isNull`, `isNotNull`, `inList`, `notInList`, `isDistinctFrom`, `asAlias`.
- Python: `is_null`, `is_not_null`, `in_list`, `not_in_list`, `is_distinct_from`, `as_alias`.
- Go: `IsNull`, `IsNotNull`, `InList`, `NotInList`, `IsDistinctFrom`, `AsAlias`.

Check the generated package for the exact signature; the list above is the semantic surface.
