---
title: Joins and relations
summary: Generate relation bindings from foreign keys, join with on(), and use on_alias() or on_composite() when the condition needs aliases or multiple columns.
section: Guides
order: 90
audience: developers joining related tables
prerequisites:
  - generated table modules
  - generated relation metadata
stability: experimental
related:
  - title: SQL builder
    url: /docs/concepts/sql-builder/
  - title: Schema codegen
    url: /docs/concepts/codegen/
---

Foreign keys are generated as relation metadata. The metadata describes the columns; the join stays explicit.

## Join with a generated relation

```lt
example_join :: package {
  db { create } :: import
  dialect { postgres } :: import
  relations { on } :: import
  schema_relations { POSTS_USERS } :: import
  schema_table_posts { POSTS } :: import
  schema_table_users { USERS } :: import
  select { build } :: import

  DB :: create(postgres())
  QUERY :: DB
    .select()
    .fields([USERS.name, POSTS.title])
    .from(USERS)
    .inner_join(POSTS, on(POSTS_USERS))

  RESULT :: build(QUERY)
}
```

```sql
select "users"."name", "posts"."title" from "users"
inner join "posts" on "posts"."user_id" = "users"."id"
```

`on(rel)` renders the forward or inverse condition in the form `from.column = to.column`. The binding name is the table pair: `POSTS_USERS` for posts → users, `USERS_POSTS` for the inverse.

## Join with aliases

Aliasing clones the table metadata and requalifies every column.

```lt
example_alias_join :: package {
  db { create } :: import
  dialect { postgres } :: import
  relations { on_alias } :: import
  schema_relations { POSTS_USERS } :: import
  schema_table_posts { POSTS } :: import
  schema_table_users { USERS } :: import
  select { build } :: import

  DB :: create(postgres())
  USERS_ALIAS :: USERS.alias("u")
  POSTS_ALIAS :: POSTS.alias("p")
  QUERY :: DB
    .select()
    .fields([USERS_ALIAS.name, POSTS_ALIAS.title])
    .from(USERS_ALIAS)
    .inner_join(POSTS_ALIAS, on_alias(POSTS_USERS, "p", "u"))

  RESULT :: build(QUERY)
}
```

```sql
select "u"."name", "p"."title" from "users" "u"
inner join "posts" "p" on "p"."user_id" = "u"."id"
```

`on_alias(rel, from_alias, to_alias)` takes the aliases in the direction of the join condition. Predicates on an aliased table must use the alias bindings (`USERS_ALIAS.id`, not `USERS.id`; `u` is only the SQL alias).

## Composite foreign keys

A composite key generates `CompositeRelationMeta`. Use `on_composite(rel)`; it combines every column pair with `AND`. For an aliased composite join, build the predicate from the aliased columns directly.

## Join types

The select builder exposes:

- `left_join`
- `inner_join`
- `right_join`
- `full_join`

All take a table and an expression. An explicit column comparison is valid too:

```lt
// after .from(USERS)
.inner_join(POSTS, POSTS.user_id.eq_col(USERS.id))
```

## Next

- [DML and returning](/docs/guides/dml-and-returning/) covers writes.
- [Operators](/docs/reference/operators/) lists `eq_col` and the comparison operators.
