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
export struct UsersTable {
  embed table_info: Table
  id: IntColumn
  name: StrColumn
  active: BoolColumn
  age: NullableIntColumn
}
```

A module-level binding is generated too:

```lt
export let users: UsersTable = UsersTable(...)
```

That binding can be passed where a `Table` is expected, so `from(users)`, `insert(users)`, and `join(..., users)` all work. SQL metadata stays at `users.table_info.*`.

## Columns are expressions

Every generated column embeds an `Expr` and keeps its table, column, SQL type, and nullability. This is why a column can be passed directly to `fields([users.id])`, `order_by([users.name.asc()])`, or `returning([users.id])`.

Nullable columns use `Nullable<...>Column`. Predicates still accept raw values; assignments take `Option<T>`, so a nullable column is written as `users.email.assign(Some("a@b"))` or `users.email.assign(None)`.

## Aliases and relations

Each table package emits `alias(t, name)`. Aliasing clones the table metadata and requalifies every column, which makes joins and self-joins readable:

```lt
let u = users.alias("u")
let p = posts.alias("p")
```

Foreign keys become `RelationMeta` bindings in `schema_relations`: forward as `posts_users`, inverse as `users_posts`. Composite keys become `CompositeRelationMeta`. Joins stay explicit; the relation binding only supplies the condition:

```lt
inner_join(q, posts, on(posts_users))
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
| `schema_all.lt` | Imports every table package for the build entry |

Generated files are never edited by hand. `schema:check` compares the emitted tree with the committed IR and fails on drift.

## Next

- [Schema types](/docs/reference/schema-types/) explains the type mapping.
- [Operators](/docs/reference/operators/) lists what each column type can do.
