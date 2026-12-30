# Schema codegen

Pipeline:

```
Postgres
  -> prisma db pull --force
  -> prisma/schema.prisma
  -> prisma generate
  -> schema/schema.json + schema/unsupported.json
  -> sql-builder schema generate (crates/schema)
  -> drizzle/src/generated/schema_*.lt
```

The canonical IR is `schema/schema.json` (version 3). `schema/unsupported.json`
records schema features that are not emitted yet. Neither file is hand-edited.

## Prisma setup

Pin Prisma 7.10.x; DMMF and the generator helper are not semver-stable.

```sh
pnpm add -D prisma@7.10.1 @prisma/generator-helper@7.10.1
```

Prisma 7 reads the connection URL from `prisma.config.ts`; `prisma/schema.prisma`
only declares the datasource provider and schemas. Add this generator to
`prisma/schema.prisma` after `prisma db pull`:

```prisma
generator ltSchema {
  provider     = "node ./schema/prisma-generator.mjs"
  output       = "../schema"
  ignoreTables = "schema_migrations"
}
```

`ignoreTables` is a comma-separated list of SQL table names that must not appear in the
IR. It is used here to keep dbmate's `schema_migrations` out of the generated accessors.

Then:

```sh
pnpm exec prisma generate
pnpm run schema:generate
```

`--allow-unsupported` emits `UnsupportedColumn` for columns whose database type
has no LT mapping. Without it, codegen fails and lists the offending columns.
The application schema currently has no unsupported columns; the flag is for the
fixture experiments that deliberately contain `jsonb`/arrays. When the allow flag
is used, the `unsupported.json` baseline is what gates the change.

## Commands

| Command | Meaning |
|---|---|
| `pnpm run schema:generate` | Write generated LT; fail on unsupported columns. |
| `pnpm run schema:generate:allow` | Same, but emit `UnsupportedColumn`. |
| `pnpm run schema:check` | Fail if generated LT is stale. |
| `pnpm run schema:check:allow` | Same, for fixture experiments with unsupported columns. |
| `pnpm run schema:test` | Rust unit tests and an LT compile check. |
| `pnpm run schema:db:up` | Start the fixture Postgres on port 5434. |
| `pnpm run schema:db:down` | Stop and remove the fixture database. |
| `pnpm run schema:introspect` | `prisma db pull --force && prisma generate`. |
| `pnpm run schema:playground` | Build the static schema playground. |
| `pnpm run verify:local` | Full local gate: v2 verify + DB roundtrip + playground. |

CI only runs the schema codegen gate (introspection, codegen, unit tests, formatting,
drift check). The heavy native TS/Py/Go gates, database roundtrips, and playground
are local commands so they do not consume GitHub Actions minutes on every push.

`pnpm run verify:local` also runs `drizzle/parity/schema-integration.test.ts`,
which applies the application migrations and checks the generated schema against the real
`users`/`posts` tables.

Custom output:

```sh
cargo run --quiet --bin sql-builder -- schema generate --out path/to/builder/src/generated
```

## Current schema

The committed `schema/schema.json` and generated `.lt` come from the application
migrations in `db/migrations/postgres` (10 tables, 1 enum, 3 foreign keys).
`schema_migrations` is excluded via `ignoreTables`. `db/migrations/postgres/20260102000000_schema_features.sql`
adds the enum, unique email, and foreign keys that the application schema now exercises.
Indexes and composite unique constraints are recorded as `IndexMeta` on `TableMeta`.
Tables in non-public schemas are emitted too; when two schemas share a table name the
accessor gets the schema prefix (`auth_users`).

The separate fixture below is only for exercising unsupported types and non-public schema
cases; it is not the app schema.

## Fixture

`schema/fixtures/postgres.sql` is intentionally separate from
`db/migrations`. It covers an enum, foreign key, composite primary key,
nullability/defaults, `jsonb`, `uuid`, `timestamp`, `numeric`, and a
non-public schema.

```sh
docker compose -f schema/fixtures/docker-compose.yml up -d --wait
DATABASE_URL=postgres://gntrees:gntrees@localhost:5434/gntrees_schema \
  pnpm exec prisma db pull --force
docker compose -f schema/fixtures/docker-compose.yml down -v
```

The DMMF fixture used by the unit tests is
`schema/test/fixtures/dmmf.json`.

## Generated shape

```
schema_meta.lt          ColumnMeta, TableMeta, IndexMeta
schema_int.lt           IntColumn + operators + assign/assign_null
schema_str.lt           StrColumn + operators (including like/ilike)
schema_bool.lt          BoolColumn + equality/null operators
schema_decimal.lt       DecimalColumn (string values)
schema_uuid.lt          UuidColumn (string values)
schema_temporal.lt      TemporalColumn (string values)
schema_enum_<name>.lt   enum + column + value mapping
schema_nullable_<type>.lt Nullable<...>Column + assign(Option<T>)
schema_unsupported.lt   UnsupportedColumn (no operators)
schema_relations.lt     RelationMeta/CompositeRelationMeta + forward/inverse bindings
schema_table_<name>.lt  table struct + binding `USERS` + `alias(t, name)`
schema_all.lt           imports every table package for the build entry
schema_tables.lt        only TableMeta bindings such as `USERS_META` + `ALL_TABLE_META`
```

The AST is handwritten in `drizzle/src/expr.lt`; generated packages import it via
`expr { ColumnRef, Expr } :: import` (import v5, not a file path). Generated
packages import stdlib dependencies explicitly too: `list { List } :: import "std"`
for `List<...>` annotations and `json { Value } :: import "std"` (or
`json { Value, JsonNumber } :: import "std"`) for value carriers. A table struct
embeds the neutral table metadata, so it can be passed where `Table` is expected:

```lt
example_query :: package {
  schema_table_users { USERS } :: import
  db { create } :: import
  dialect { postgres } :: import
  select { build } :: import

  QUERY :: create(postgres()).select().from(USERS).where(USERS.id.eq(1))
  RESULT :: build(QUERY)
}
```

`USERS.id.eq(...)` returns `expr.Expr`. A typed column also embeds its own `Expr`, so it
can sit directly in `List<Expr>`: `.fields([USERS.id, USERS.name])`.

Aliases clone the metadata and requalify every column:

```lt
example_alias :: package {
  schema_table_users { USERS } :: import
  db { create } :: import
  dialect { postgres } :: import
  select :: import

  ALIASED :: USERS.alias("u")
  QUERY :: create(postgres()).select().fields([ALIASED.id]).from(ALIASED)   // from "users" "u", column "u"."id"
}
```

Foreign keys are emitted as neutral metadata. `drizzle/src/relations.lt` turns a
relation binding into a join condition:

```lt
example_join :: package {
  schema_table_users { USERS } :: import
  schema_table_posts { POSTS } :: import
  schema_relations { POSTS_USERS } :: import
  db { create } :: import
  dialect { postgres } :: import
  relations { on } :: import
  select { inner_join } :: import

  QUERY :: inner_join(create(postgres()).select().from(USERS), POSTS, on(POSTS_USERS))
}
```

`on(rel)` renders the canonical `from.column = to.column` form for both the forward
(`posts_users`) and inverse (`users_posts`) binding. For aliased tables use
`on_alias(rel, from_alias, to_alias)`; predicates on an aliased table use the typed
`alias(t, name)` binding so column accessors carry the alias.

Composite foreign keys are emitted as `CompositeRelationMeta`; `on_composite(rel)` combines
every column pair with AND.

INSERT and UPDATE values use the same generated columns:

```lt
example_insert :: package {
  schema_table_users { USERS } :: import
  insert :: import

  ROW :: [USERS.name.assign("ana"), USERS.active.assign(true)]
  QUERY :: insert.values(insert.create(USERS), ROW)
}
```

Omitted columns fall back to the database default (INSERT) or stay unchanged (UPDATE).
`assign_null(users.email)` writes an explicit NULL. Nullable columns use the generated
`Nullable<...>Column` type, so their assignment takes `Option<T>`:
`users.email.assign(Some("a@b"))` or `users.email.assign(None)`. Predicates keep taking
raw values (`users.email.eq("a@b")`, `users.email.is_null()`).

## Playground

`schema/playground/` builds a static gallery of 10 cases: table, column types, composite
key, foreign key, ambiguous foreign key, composite foreign key, unsupported `jsonb`/array,
non-public schema, naming, and composite unique/index.

```sh
pnpm run schema:playground
# open schema/playground/out/index.html
```

Each case shows the DMMF input, `schema.json`, `unsupported.json`, generated LT files,
and the `lt check` result. IR snapshots live next to the case as
`<id>.expected.json`; regenerate deliberately with:

```sh
cargo run --quiet --bin sql-builder -- playground schema --update
```

## Known DMMF blind spots

Prisma's DMMF does not carry check constraints, view definitions, partial-index
`where` predicates, RLS policies, or always-exact native types. Those are
documented as blind spots; they are not reported as "unsupported" because the
generator cannot see them. See `docs/plans/schema-codegen-legacy-2026-12-30.md`.
