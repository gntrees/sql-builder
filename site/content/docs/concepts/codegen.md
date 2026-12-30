---
title: Schema codegen
summary: One package per table, typed column accessors, relation metadata, and aliases generated from the committed schema IR.
section: Concepts
order: 40
audience: developers reading or extending the generated table modules
prerequisites:
  - schema.json (IR v3)
stability: experimental
related:
  - title: Schema IR
    url: /docs/concepts/schema-ir/
  - title: Schema types
    url: /docs/reference/schema-types/
---

Codegen turns `schema/schema.json` into Lingua Tungga packages under `drizzle/src/generated/`.

## Shape of a table

Each table gets its own package. The table struct embeds neutral metadata and exposes one typed field per column:

```lt
schema_table_users :: package {
  schema { Column, Table } :: import
  schema_int { IntColumn } :: import
  schema_str { StrColumn } :: import
  schema_bool { BoolColumn } :: import
  schema_nullable_int { NullableIntColumn } :: import

  export UsersTable :: struct {
    embed table_info: Table
    id: IntColumn
    name: StrColumn
    active: BoolColumn
    age: NullableIntColumn
  }

  export USERS: UsersTable :: UsersTable(...)
}
```

Generated packages also import their stdlib dependencies explicitly: scalar packages use `list { List } :: import "std"` for list-typed operators and `json { Value } :: import "std"` (or `json { Value, JsonNumber } :: import "std"`) for value payloads.

That binding can be passed where a `Table` is expected, so `from(USERS)`, `insert(USERS)`, and `join(..., USERS)` all work. SQL metadata stays at `USERS.table_info.*`.

## Columns are expressions

Every generated column embeds an `Expr` and keeps its table, column, SQL type, and nullability. This is why a column can be passed directly to `fields([USERS.id])`, `order_by([USERS.name.asc()])`, or `returning([USERS.id])`.

Nullable columns use `Nullable<...>Column`. Predicates still accept raw values; assignments take `Option<T>`, so a nullable column is written as `USERS.email.assign(Some("a@b"))` or `USERS.email.assign(None)`.

## Aliases and relations

Each table package emits `alias(t, name)`. Aliasing clones the table metadata and requalifies every column, which makes joins and self-joins readable:

```lt
example_aliases :: package {
  schema_table_users { USERS } :: import
  schema_table_posts { POSTS } :: import

  USERS_ALIAS :: USERS.alias("u")
  POSTS_ALIAS :: POSTS.alias("p")
}
```

Foreign keys become `RelationMeta` bindings in `schema_relations`: forward as `POSTS_USERS`, inverse as `USERS_POSTS`. Composite keys become `CompositeRelationMeta`. Joins stay explicit; the relation binding only supplies the condition:

```lt
example_join_condition :: package {
  db { create } :: import
  dialect { postgres } :: import
  select { inner_join } :: import
  relations { on } :: import
  schema_relations { POSTS_USERS } :: import
  schema_table_posts { POSTS } :: import
  schema_table_users { USERS } :: import

  QUERY :: inner_join(create(postgres()).select().from(USERS), POSTS, on(POSTS_USERS))
}
```

## Files you will see

| File | Contents |
| --- | --- |
| `schema_meta.lt` | Neutral column, table, and index metadata |
| `schema_int.lt`, `schema_str.lt`, `schema_bool.lt` | Typed columns and operators |
| `schema_decimal.lt`, `schema_uuid.lt`, `schema_temporal.lt` | String-backed specialized columns |
| `schema_enum_<name>.lt` | Enum values, column type, and value mapping |
| `schema_nullable_<type>.lt` | Nullable wrapper with `Option<T>` assignment |
| `schema_relations.lt` | Forward and inverse relation bindings |
| `schema_table_<name>.lt` | Table struct, binding, and `alias()` |
| `schema_all.lt` | Imports every table package with per-item `export` for the build entry |

Generated files are never edited by hand. `schema:check` compares the emitted tree with the committed IR and fails on drift.

## Next

- [Schema types](/docs/reference/schema-types/) explains the type mapping.
- [Operators](/docs/reference/operators/) lists what each column type can do.
