---
title: DML and returning
summary: Insert, update, and delete rows with the same table bindings, then ask for returned columns where the dialect supports it.
section: Guides
order: 100
audience: developers writing data-changing statements
prerequisites:
  - generated table modules
  - familiarity with SQL INSERT, UPDATE, and DELETE
stability: experimental
related:
  - title: SQL builder
    url: /docs/concepts/sql-builder/
  - title: Operators
    url: /docs/reference/operators/
---

The same `Db` and table bindings drive writes. Values are still bound parameters, and `build()` still returns SQL plus an ordered parameter list.

## Insert one row

```lt
let d = create(postgres())
let i = d
  .insert(users)
  .values([
    users.name.assign("Ana"),
    users.active.assign(true),
  ])

build(i)
```

Omitted columns fall back to the database default. Use `assign_null(column)` to write an explicit `NULL`.

## Insert many rows

```lt
let i = d.insert(users).values_many([
  [users.name.assign("Ana"), users.active.assign(true)],
  [users.name.assign("Ben"), users.active.assign(false)],
])
```

## Conflicts

The insert builder exposes:

- `on_conflict_do_nothing()`
- `on_conflict_do_nothing_target(columns)`
- `on_conflict_do_update(columns, assignments)`
- `on_duplicate_key_update(assignments)`

The last one is the MySQL form. Choose the method that matches your dialect rather than relying on a silent fallback.

## Update

```lt
let u = d
  .update(users)
  .set([users.name.assign("Ana")])
  .where(users.id.eq(1))

build(u)
```

`set` takes assignments, and `where` takes an expression. An update without a `where` is allowed by the builder; add one unless you intend to touch every row.

## Delete

```lt
let r = d
  .delete(users)
  .where(users.id.eq(1))
  .returning([users.id])

build(r)
```

## Returning

`returning([...])` takes column expressions. `returning_all_columns()` requests the generated column set. Availability depends on the database and statement, so verify it against your target before relying on returned rows.

## Nullable columns

Nullable columns assign `Option<T>`:

```lt
users.email.assign(Some("ana@example.com"))
users.email.assign(None)
```

Predicates still take raw values, for example `users.email.eq("ana@example.com")` or `users.email.is_null()`.

## Next

- [SQL builder](/docs/concepts/sql-builder/) shows the statement lifecycle.
- [Compatibility](/docs/compatibility/) lists the current runtime boundary.
