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
import schema_relations { posts_users } "./generated/schema_relations.lt"
import relations { on } "./relations.lt"

let d = create(postgres())
let q = d
  .select()
  .fields([users.name, posts.title])
  .from(users)
  .inner_join(posts, on(posts_users))

build(q)
```

```sql
select "users"."name", "posts"."title" from "users"
inner join "posts" on "posts"."user_id" = "users"."id"
```

`on(rel)` renders the forward or inverse condition in the form `from.column = to.column`. The binding name is the table pair: `posts_users` for posts → users, `users_posts` for the inverse.

## Join with aliases

Aliasing clones the table metadata and requalifies every column.

```lt
let u = users.alias("u")
let p = posts.alias("p")
let q = d
  .select()
  .fields([u.name, p.title])
  .from(u)
  .inner_join(p, on_alias(posts_users, "p", "u"))

build(q)
```

```sql
select "u"."name", "p"."title" from "users" "u"
inner join "posts" "p" on "p"."user_id" = "u"."id"
```

`on_alias(rel, from_alias, to_alias)` takes the aliases in the direction of the join condition. Predicates on an aliased table must use the aliased column bindings (`u.id`, not `users.id`).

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
.inner_join(posts, posts.user_id.eq_col(users.id))
```

## Next

- [DML and returning](/docs/guides/dml-and-returning/) covers writes.
- [Operators](/docs/reference/operators/) lists `eq_col` and the comparison operators.
