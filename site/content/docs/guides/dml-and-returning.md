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
example_insert :: package {
  db { create } :: import
  dialect { postgres } :: import
  insert :: import
  schema_table_users { USERS } :: import

  DB :: create(postgres())
  INSERT_ROW :: DB
    .insert(USERS)
    .values([
      USERS.name.assign("Ana"),
      USERS.active.assign(true),
    ])

  RESULT :: insert.build(INSERT_ROW)
}
```

Omitted columns fall back to the database default. Use `assign_null(column)` to write an explicit `NULL`.

## Insert many rows

```lt
example_insert_many :: package {
  db { create } :: import
  dialect { postgres } :: import
  schema_table_users { USERS } :: import

  DB :: create(postgres())
  INSERT_MANY :: DB.insert(USERS).values_many([
    [USERS.name.assign("Ana"), USERS.active.assign(true)],
    [USERS.name.assign("Ben"), USERS.active.assign(false)],
  ])
}
```

`values_many` takes `List<List<Assignment>>`. The literal needs no `list` import, but a package that names `List` in a type annotation imports `list { List } :: import "std"`.

## Conflicts

The insert builder exposes:

- `on_conflict_do_nothing()`
- `on_conflict_do_nothing_target(columns)`
- `on_conflict_do_update(columns, assignments)`
- `on_duplicate_key_update(assignments)`

The last one is the MySQL form. Choose the method that matches your dialect rather than relying on a silent fallback.

## Update

```lt
example_update :: package {
  db { create } :: import
  dialect { postgres } :: import
  schema_table_users { USERS } :: import
  update :: import

  DB :: create(postgres())
  UPDATE_ROW :: DB
    .update(USERS)
    .set([USERS.name.assign("Ana")])
    .where(USERS.id.eq(1))

  RESULT :: update.build(UPDATE_ROW)
}
```

`set` takes assignments, and `where` takes an expression. An update without a `where` is allowed by the builder; add one unless you intend to touch every row.

## Delete

```lt
example_delete :: package {
  db { create } :: import
  delete :: import
  dialect { postgres } :: import
  schema_table_users { USERS } :: import

  DB :: create(postgres())
  DELETE_ROW :: DB
    .delete(USERS)
    .where(USERS.id.eq(1))
    .returning([USERS.id])

  RESULT :: delete.build(DELETE_ROW)
}
```

## Returning

`returning([...])` takes column expressions. `returning_all_columns()` requests the generated column set. Availability depends on the database and statement, so verify it against your target before relying on returned rows.

## Nullable columns

Nullable columns assign `Option<T>`:

```lt
USERS.email.assign(Some("ana@example.com"))
USERS.email.assign(None)
```

Predicates still take raw values, for example `USERS.email.eq("ana@example.com")` or `USERS.email.is_null()`.

## Next

- [SQL builder](/docs/concepts/sql-builder/) shows the statement lifecycle.
- [Compatibility](/docs/compatibility/) lists the current runtime boundary.
