---
title: Dialects and parity
summary: Postgres, MySQL, and SQLite each get their own quoting and placeholder rules, checked against a frozen drizzle-orm 0.44.4 oracle.
section: Concepts
order: 60
audience: developers relying on cross-dialect behavior
prerequisites:
  - SQL builder concepts
stability: experimental
related:
  - title: Compatibility
    url: /docs/compatibility/
  - title: Playground
    url: /docs/playground/
---

A dialect determines identifier quoting, placeholder syntax, and a few rendering choices. Construct one explicitly:

```lt
example_dialects :: package {
  db { create } :: import
  dialect { mysql, postgres, sqlite } :: import

  PG :: create(postgres())
  MY :: create(mysql())
  SQ :: create(sqlite())
}
```

The builder is the same. Only the rendered bytes differ.

## The same query in three dialects

For `fields([USERS.id, USERS.name]).from(USERS).where(USERS.active.eq(true))`:

```sql
-- Postgres
select "users"."id", "users"."name" from "users" where "users"."active" = $1

-- MySQL
select `users`.`id`, `users`.`name` from `users` where `users`.`active` = ?

-- SQLite
select "users"."id", "users"."name" from "users" where "users"."active" = ?
```

The parameter is `true` in each case. Parameters stay ordered and bound.

## What parity means

The reference is `drizzle-orm@0.44.4`, pinned. Comparisons use the rendered SQL string plus the ordered parameter list, case by case, for all three dialects.

Dialect quirks are reproduced, not improved. If Drizzle quotes an identifier in an unexpected way, the port does the same. That is the point of the gate: a quiet improvement would be a parity failure.

Three layers keep it honest:

1. **Differential fixtures** — recorded Drizzle output for a fixed case set, hashed and checked in.
2. **Database roundtrip** — the same statements executed against Postgres and MySQL, compared on real rows.
3. **Static gallery** — every case rendered for all three targets and all three dialects.

The playground is generated from the same fixtures the gates use, so it cannot describe a state the repository is not in.

## When Drizzle moves

The pin is deliberate. A Drizzle upgrade requires re-recording fixtures and reviewing the diff; the port does not silently follow a new release. See [Compatibility](/docs/compatibility/) for the current boundary.

## Next

- [Playground](/docs/playground/) shows the recorded cases.
- [Compatibility](/docs/compatibility/) lists the known limits.
