// Differential gate for the drizzle port on Lingua Tungga v2.
//
// Expected values always come from drizzle-orm 0.44.4 itself. A fixture is
// green only when the .lt implementation produces byte-identical `sql` and
// `params`.
const recording = process.env.RECORD_ORACLE === "1";
const records: { name: string; expected: unknown; actual: unknown }[] = [];
// While recording, run every describe body so the cases register, but skip the
// tests themselves: `diff` records instead of asserting.
const describe: (name: string, fn: () => void) => void = recording
  ? (_name, fn) => fn()
  : nodeDescribe;
const test: (name: string, fn: () => unknown) => void = recording ? () => undefined : nodeTest;
import { writeFile } from "node:fs/promises";
import { describe as nodeDescribe, expect, test as nodeTest } from "./harness";
import { and, asc, between, count, desc, eq, exists, gt, ilike, inArray, isNotNull, isNull, like, ne, not, notBetween, notIlike, notInArray, notLike, or, sql as drizzleSql, sum } from "drizzle-orm";
import { int as myInt, mysqlTable, MySqlDatabase, MySqlDialect, varchar } from "drizzle-orm/mysql-core";
import { BaseSQLiteDatabase, integer as sqInt, sqliteTable, SQLiteSyncDialect, text as sqText } from "drizzle-orm/sqlite-core";
import { PgDatabase } from "drizzle-orm/pg-core";
import { alias, integer, pgSchema, pgTable, serial, text } from "drizzle-orm/pg-core";
import { PgDialect } from "drizzle-orm/pg-core";

import type { JsonNumber } from "../../generated/drizzle/typescript/_lingua_rt";
import { _lt_dialect_mysql as mysql, _lt_dialect_postgres as postgres, _lt_dialect_sqlToQuery as sqlToQuery } from "../../generated/drizzle/typescript/src/dialect";
import { _lt_sql_core_append as append, _lt_sql_core_bool as bool, _lt_sql_core_number as numberParam, _lt_sql_core_identifier as identifier, _lt_sql_core_int as int, _lt_sql_core_nullValue as nullValue, _lt_sql_core_param as param, _lt_sql_core_raw as raw, _lt_sql_core_str as str } from "../../generated/drizzle/typescript/src/sql_core";
import type { _lt_sql_core_Sql as Sql } from "../../generated/drizzle/typescript/src/sql_core";
import { _lt_value_Value as Value } from "../../generated/drizzle/typescript/src/value";


import * as ltsql from "../../generated/drizzle/typescript/src/sql_core";
import * as lttag from "../../generated/drizzle/typescript/src/sql_tag";
import * as ltsel from "../../generated/drizzle/typescript/src/select";
import * as ltsch from "../../generated/drizzle/typescript/src/schema";
import * as ltexpr from "../../generated/drizzle/typescript/src/expr";
import * as ltins from "../../generated/drizzle/typescript/src/insert";
import * as ltupd from "../../generated/drizzle/typescript/src/update";
import * as ltdel from "../../generated/drizzle/typescript/src/delete";
import * as ltdb from "../../generated/drizzle/typescript/src/db";
import { _lt_schema_col as col, _lt_schema_plain as plain, _lt_schema_ref as ref, _lt_schema_withAlias as withAlias, _lt_schema_withSchema as withSchema, _lt_schema_withSchemaAlias as withSchemaAlias } from "../../generated/drizzle/typescript/src/schema";
import { _lt_pg_core_integer as pgInteger, _lt_pg_core_serial as ltSerial, _lt_pg_core_text as ltText } from "../../generated/drizzle/typescript/src/pg_core";
import { _lt_mysql_core_int as ltMyInt, _lt_mysql_core_varchar as ltMyVarchar } from "../../generated/drizzle/typescript/src/mysql_core";
import { _lt_sqlite_core_integer as ltSqInt, _lt_sqlite_core_text as ltSqText } from "../../generated/drizzle/typescript/src/sqlite_core";
import { _lt_dialect_mysql as mysqlDialect, _lt_dialect_sqlite as sqliteDialect } from "../../generated/drizzle/typescript/src/dialect";

type Outcome = { sql: string; params: unknown[] };

const pg = new PgDialect();

function native(value: Value): unknown {
  switch (value.tag) {
    case "Null":
      return null;
    case "Bool":
    case "Str":
      return value.values[0];
    case "Int":
      return Number(value.values[0]);
    case "Number":
      return Number(value.values[0]);
    default:
      throw new Error(`unsupported value tag in a flat parameter: ${value.tag}`);
  }
}

function fromLt(rendered: { sql: string; params: readonly Value[] }): Outcome {
  return { sql: rendered.sql, params: rendered.params.map(native) };
}

function fromDrizzle(result: { sql: string; params: unknown[] }): Outcome {
  return { sql: result.sql, params: result.params };
}

function diff(name: string, expected: Outcome, actual: Outcome) {
  if (recording) {
    if (JSON.stringify(expected) !== JSON.stringify(actual)) {
      throw new Error(`recording mismatch: ${name}`);
    }
    records.push({ name, expected, actual });
    return;
  }
  test(name, () => {
    expect(actual).toEqual(expected);
  });
}

describe("postgres", () => {
  diff(
    "raw sql is passed through",
    fromDrizzle(pg.sqlToQuery(drizzleSql`select 1`)),
    fromLt(sqlToQuery(postgres(), raw("select 1"))),
  );

  diff(
    "one parameter is numbered $1",
    fromDrizzle(pg.sqlToQuery(drizzleSql`select ${"x"}`)),
    fromLt(sqlToQuery(postgres(), append(raw("select "), param(Value.Str("x"))))),
  );
});

function list<T>(items: readonly T[]): readonly T[] {
  return items;
}

function cat(...parts: Sql[]): Sql {
  return parts.reduce((acc, part) => append(acc, part), raw(""));
}

describe("identifiers and typed parameters", () => {
  const my = new MySqlDialect();

  diff(
    "identifiers are quoted and table-qualified",
    fromDrizzle(
      pg.sqlToQuery(
        drizzleSql`select ${drizzleSql.identifier("users")}.${drizzleSql.identifier("id")} from ${drizzleSql.identifier("users")}`,
      ),
    ),
    fromLt(
      sqlToQuery(
        postgres(),
        cat(raw("select "), identifier("users"), raw("."), identifier("id"), raw(" from "), identifier("users")),
      ),
    ),
  );

  diff(
    "identifier quotes are not escaped (drizzle quirk)",
    fromDrizzle(pg.sqlToQuery(drizzleSql`select ${drizzleSql.identifier('we"ird')}`)),
    fromLt(sqlToQuery(postgres(), cat(raw("select "), identifier('we"ird')))),
  );

  diff(
    "mysql identifiers use backticks",
    fromDrizzle(my.sqlToQuery(drizzleSql`select ${drizzleSql.identifier("users")}`)),
    fromLt(sqlToQuery(mysql(), cat(raw("select "), identifier("users")))),
  );

  diff(
    "every scalar parameter type keeps its order",
    fromDrizzle(pg.sqlToQuery(drizzleSql`select ${1}, ${true}, ${false}, ${null}, ${2.5}, ${"x"}`)),
    fromLt(
      sqlToQuery(
        postgres(),
        lttag._lt_sql_tag_sql(
          list(["select ", ", ", ", ", ", ", ", ", ", ", ""]),
          list([
            Value.Int(1n),
            Value.Bool(true),
            Value.Bool(false),
            Value.Null,
            Value.Number("2.5" as JsonNumber),
            Value.Str("x"),
          ]),
        ),
      ),
    ),
  );

  diff(
    "parameter factories match the tag",
    fromDrizzle(pg.sqlToQuery(drizzleSql`select ${1}, ${2.5}, ${true}, ${null}, ${"x"}`)),
    fromLt(
      sqlToQuery(
        postgres(),
        cat(raw("select "), int(1n), raw(", "), numberParam("2.5" as JsonNumber), raw(", "), bool(true), raw(", "), nullValue(), raw(", "), str("x")),
      ),
    ),
  );
});

describe("schema references", () => {
  const users = pgTable("users", { id: serial("id"), name: text("name") });
  const usersTable = plain("users", list([ltSerial("id"), ltText("name")]));

  diff(
    "column is table-qualified",
    fromDrizzle(pg.sqlToQuery(drizzleSql`${users.id}`)),
    fromLt(sqlToQuery(postgres(), ltexpr._lt_expr_toSql(col(usersTable, "id")))),
  );

  diff(
    "table ref has no qualification",
    fromDrizzle(pg.sqlToQuery(drizzleSql`${users}`)),
    fromLt(sqlToQuery(postgres(), ref(usersTable))),
  );

  const aliased = alias(users, "u");
  const aliasedTable = withAlias("users", "u", list([ltSerial("id")]));

  diff(
    "aliased column uses the alias",
    fromDrizzle(pg.sqlToQuery(drizzleSql`${aliased.id}`)),
    fromLt(sqlToQuery(postgres(), ltexpr._lt_expr_toSql(col(aliasedTable, "id")))),
  );

  diff(
    "aliased ref is the alias only",
    fromDrizzle(pg.sqlToQuery(drizzleSql`${aliased}`)),
    fromLt(sqlToQuery(postgres(), ref(aliasedTable))),
  );

  const auth = pgSchema("auth");
  const accounts = auth.table("accounts", { id: integer("account_id") });
  const accountsTable = withSchema("accounts", "auth", list([pgInteger("account_id")]));

  diff(
    "schema-qualified column",
    fromDrizzle(pg.sqlToQuery(drizzleSql`${accounts.id}`)),
    fromLt(sqlToQuery(postgres(), ltexpr._lt_expr_toSql(col(accountsTable, "account_id")))),
  );

  diff(
    "schema-qualified table ref",
    fromDrizzle(pg.sqlToQuery(drizzleSql`${accounts}`)),
    fromLt(sqlToQuery(postgres(), ref(accountsTable))),
  );

  const aliasedAccounts = withSchemaAlias("accounts", "auth", "a", list([pgInteger("account_id")]));
  const schemaDb = new (PgDatabase as any)(new PgDialect(), {});
  diff(
    "schema-qualified alias replaces the schema qualification",
    fromDrizzle(schemaDb.select({ id: alias(accounts, "a").id }).from(alias(accounts, "a")).toSQL()),
    fromLt(
      sqlToQuery(
        postgres(),
        ltsel._lt_select_toSql(
          ltsel._lt_select_fields(
            ltsel._lt_select_from(ltdb._lt_db_select(ltdb._lt_db_create(postgres())), aliasedAccounts),
            list([ltsch._lt_schema_field(aliasedAccounts, "account_id")]),
          ),
        ),
      ),
    ),
  );
});

describe("select", () => {
  const users = pgTable("users", { id: serial("id"), name: text("name"), age: integer("age") });
  const t = plain("users", list([ltSerial("id"), ltText("name"), pgInteger("age")]));
  const db = new (PgDatabase as any)(new PgDialect(), {});
  const lt = ltdb._lt_db_create(postgres());
  const q = () => ltsel._lt_select_from(ltdb._lt_db_select(lt), t);
  const build = (builder: ReturnType<typeof q>): Outcome => {
    const result = ltsel._lt_select_build(builder);
    if (result.tag === "err") {
      throw new Error(`build failed: ${result.values[0]?.tag}`);
    }
    return fromLt(result.values[0]);
  };
  const check = (name: string, expected: Outcome, builder: ReturnType<typeof q>) => {
    diff(name, expected, build(builder));
  };
  const c = (name: string) => ltsch._lt_schema_col(t, name);
  const f = (name: string) => ltsch._lt_schema_field(t, name);

  check(
    "single column is unqualified",
    fromDrizzle(db.select({ id: users.id }).from(users).toSQL()),
    ltsel._lt_select_fields(q(), list([f("id")])),
  );

  check(
    "empty selection means every column",
    fromDrizzle(db.select().from(users).toSQL()),
    q(),
  );

  check(
    "where equality",
    fromDrizzle(db.select({ id: users.id }).from(users).where(eq(users.id, 1)).toSQL()),
    ltsel._lt_select_where(ltsel._lt_select_fields(q(), list([f("id")])), ltexpr._lt_expr_eq(c("id"), ltexpr._lt_expr_int(1n))),
  );

  check(
    "and/or are parenthesized",
    fromDrizzle(
      db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.name, "a"), or(gt(users.age, 18), isNull(users.age))))
        .toSQL(),
    ),
    ltsel._lt_select_where(
      ltsel._lt_select_fields(q(), list([f("id")])),
      ltexpr._lt_expr_and(
        list([
          ltexpr._lt_expr_eq(c("name"), ltexpr._lt_expr_str("a")),
          ltexpr._lt_expr_or(list([ltexpr._lt_expr_gt(c("age"), ltexpr._lt_expr_int(18n)), ltexpr._lt_expr_isNull(c("age"))])),
        ]),
      ),
    ),
  );

  check(
    "not has no parentheses",
    fromDrizzle(db.select({ id: users.id }).from(users).where(not(eq(users.id, 1))).toSQL()),
    ltsel._lt_select_where(ltsel._lt_select_fields(q(), list([f("id")])), ltexpr._lt_expr_not(ltexpr._lt_expr_eq(c("id"), ltexpr._lt_expr_int(1n)))),
  );

  check(
    "ne uses <>",
    fromDrizzle(db.select({ id: users.id }).from(users).where(ne(users.id, 1)).toSQL()),
    ltsel._lt_select_where(ltsel._lt_select_fields(q(), list([f("id")])), ltexpr._lt_expr_ne(c("id"), ltexpr._lt_expr_int(1n))),
  );

  check(
    "in list",
    fromDrizzle(db.select({ id: users.id }).from(users).where(inArray(users.id, [1, 2, 3])).toSQL()),
    ltsel._lt_select_where(
      ltsel._lt_select_fields(q(), list([f("id")])),
      ltexpr._lt_expr_inList(c("id"), list([ltexpr._lt_expr_int(1n), ltexpr._lt_expr_int(2n), ltexpr._lt_expr_int(3n)])),
    ),
  );

  check(
    "empty in list becomes false",
    fromDrizzle(db.select({ id: users.id }).from(users).where(inArray(users.id, [])).toSQL()),
    ltsel._lt_select_where(ltsel._lt_select_fields(q(), list([f("id")])), ltexpr._lt_expr_inList(c("id"), list([]))),
  );

  check(
    "empty not-in list becomes true",
    fromDrizzle(db.select({ id: users.id }).from(users).where(notInArray(users.id, [])).toSQL()),
    ltsel._lt_select_where(ltsel._lt_select_fields(q(), list([f("id")])), ltexpr._lt_expr_notInList(c("id"), list([]))),
  );

  check(
    "is not null",
    fromDrizzle(db.select({ id: users.id }).from(users).where(isNotNull(users.age)).toSQL()),
    ltsel._lt_select_where(ltsel._lt_select_fields(q(), list([f("id")])), ltexpr._lt_expr_isNotNull(c("age"))),
  );

  check(
    "between",
    fromDrizzle(db.select({ id: users.id }).from(users).where(between(users.age, 1, 10)).toSQL()),
    ltsel._lt_select_where(
      ltsel._lt_select_fields(q(), list([f("id")])),
      ltexpr._lt_expr_between(c("age"), ltexpr._lt_expr_int(1n), ltexpr._lt_expr_int(10n)),
    ),
  );

  check(
    "not between",
    fromDrizzle(db.select({ id: users.id }).from(users).where(notBetween(users.age, 1, 10)).toSQL()),
    ltsel._lt_select_where(
      ltsel._lt_select_fields(q(), list([f("id")])),
      ltexpr._lt_expr_notBetween(c("age"), ltexpr._lt_expr_int(1n), ltexpr._lt_expr_int(10n)),
    ),
  );

  check(
    "like family",
    fromDrizzle(
      db
        .select({ id: users.id })
        .from(users)
        .where(and(like(users.name, "A%"), notLike(users.name, "B%"), ilike(users.name, "a%"), notIlike(users.name, "b%")))
        .toSQL(),
    ),
    ltsel._lt_select_where(
      ltsel._lt_select_fields(q(), list([f("id")])),
      ltexpr._lt_expr_and(
        list([
          ltexpr._lt_expr_like(c("name"), ltexpr._lt_expr_str("A%")),
          ltexpr._lt_expr_notLike(c("name"), ltexpr._lt_expr_str("B%")),
          ltexpr._lt_expr_ilike(c("name"), ltexpr._lt_expr_str("a%")),
          ltexpr._lt_expr_notIlike(c("name"), ltexpr._lt_expr_str("b%")),
        ]),
      ),
    ),
  );

  check(
    "order by, limit, and offset",
    fromDrizzle(
      db
        .select({ id: users.id })
        .from(users)
        .orderBy(asc(users.name), desc(users.id))
        .limit(10)
        .offset(5)
        .toSQL(),
    ),
    ltsel._lt_select_offset(
      ltsel._lt_select_limit(
        ltsel._lt_select_orderBy(
          ltsel._lt_select_fields(q(), list([f("id")])),
          list([ltexpr._lt_expr_asc(c("name")), ltexpr._lt_expr_desc(c("id"))]),
        ),
        10n,
      ),
      5n,
    ),
  );

  check(
    "aggregates and group by",
    fromDrizzle(
      db
        .select({ age: users.age, n: count() })
        .from(users)
        .groupBy(users.age)
        .having(gt(count(), 1))
        .toSQL(),
    ),
    ltsel._lt_select_having(
      ltsel._lt_select_groupBy(
        ltsel._lt_select_fields(q(), list([f("age"), ltexpr._lt_expr_countAll()])),
        list([c("age")]),
      ),
      ltexpr._lt_expr_gt(ltexpr._lt_expr_countAll(), ltexpr._lt_expr_int(1n)),
    ),
  );

  check(
    "sum over an unqualified field",
    fromDrizzle(db.select({ s: sum(users.age) }).from(users).toSQL()),
    ltsel._lt_select_fields(q(), list([ltexpr._lt_expr_sum(f("age"))])),
  );

  check(
    "distinct",
    fromDrizzle(db.selectDistinct({ id: users.id }).from(users).toSQL()),
    ltsel._lt_select_distinct(ltsel._lt_select_fields(q(), list([f("id")]))),
  );

  const aliased = alias(users, "u");
  const aliasedTable = withAlias("users", "u", list([ltSerial("id"), ltText("name"), pgInteger("age")]));

  check(
    "aliased from keeps the original name",
    fromDrizzle(db.select({ id: aliased.id }).from(aliased).toSQL()),
    ltsel._lt_select_fields(
      ltsel._lt_select_from(ltdb._lt_db_select(lt), aliasedTable),
      list([ltsch._lt_schema_field(aliasedTable, "id")]),
    ),
  );
});

describe("joins, subqueries, ctes, and set operations", () => {
  const users = pgTable("users", { id: serial("id"), name: text("name") });
  const posts = pgTable("posts", { id: serial("id"), userId: integer("user_id"), title: text("title") });
  const tu = plain("users", list([ltSerial("id"), ltText("name")]));
  const tp = plain("posts", list([ltSerial("id"), pgInteger("user_id"), ltText("title")]));
  const db = new (PgDatabase as any)(new PgDialect(), {});
  const lt = ltdb._lt_db_create(postgres());
  const base = (table: ReturnType<typeof plain>) => ltsel._lt_select_from(ltdb._lt_db_select(lt), table);
  const build = (builder: ReturnType<typeof base>): Outcome => {
    const result = ltsel._lt_select_build(builder);
    if (result.tag === "err") {
      throw new Error(`build failed: ${result.values[0]?.tag}`);
    }
    return fromLt(result.values[0]);
  };
  const check = (name: string, expected: Outcome, builder: ReturnType<typeof base>) => {
    diff(name, expected, build(builder));
  };
  const on = () => ltexpr._lt_expr_eq(ltsch._lt_schema_col(tu, "id"), ltsch._lt_schema_col(tp, "user_id"));

  check(
    "left join",
    fromDrizzle(db.select({ id: users.id }).from(users).leftJoin(posts, eq(users.id, posts.userId)).toSQL()),
    ltsel._lt_select_leftJoin(ltsel._lt_select_fields(base(tu), list([ltsch._lt_schema_field(tu, "id")])), tp, on()),
  );

  check(
    "inner join",
    fromDrizzle(db.select({ id: users.id }).from(users).innerJoin(posts, eq(users.id, posts.userId)).toSQL()),
    ltsel._lt_select_innerJoin(ltsel._lt_select_fields(base(tu), list([ltsch._lt_schema_field(tu, "id")])), tp, on()),
  );

  check(
    "right join",
    fromDrizzle(db.select({ id: users.id }).from(users).rightJoin(posts, eq(users.id, posts.userId)).toSQL()),
    ltsel._lt_select_rightJoin(ltsel._lt_select_fields(base(tu), list([ltsch._lt_schema_field(tu, "id")])), tp, on()),
  );

  check(
    "full join",
    fromDrizzle(db.select({ id: users.id }).from(users).fullJoin(posts, eq(users.id, posts.userId)).toSQL()),
    ltsel._lt_select_fullJoin(ltsel._lt_select_fields(base(tu), list([ltsch._lt_schema_field(tu, "id")])), tp, on()),
  );

  check(
    "join with order and limit",
    fromDrizzle(
      db
        .select({ id: users.id })
        .from(users)
        .leftJoin(posts, eq(users.id, posts.userId))
        .orderBy(asc(users.id))
        .limit(1)
        .toSQL(),
    ),
    ltsel._lt_select_limit(
      ltsel._lt_select_orderBy(
        ltsel._lt_select_leftJoin(ltsel._lt_select_fields(base(tu), list([ltsch._lt_schema_field(tu, "id")])), tp, on()),
        list([ltexpr._lt_expr_asc(ltsch._lt_schema_col(tu, "id"))]),
      ),
      1n,
    ),
  );

  const subInner = () =>
    ltsel._lt_select_fields(base(tu), list([ltsch._lt_schema_field(tu, "id"), ltsch._lt_schema_field(tu, "name")]));
  const subquery = db.select({ id: users.id, name: users.name }).from(users).as("s");

  check(
    "subquery in from",
    fromDrizzle(db.select({ id: subquery.id }).from(subquery).toSQL()),
    ltsel._lt_select_fields(ltsel._lt_select_fromSubquery(ltdb._lt_db_select(lt), subInner(), "s"), list([ltexpr._lt_expr_rawSql(identifier("id"))])),
  );

  check(
    "exists subquery",
    fromDrizzle(
      db
        .select({ id: users.id })
        .from(users)
        .where(exists(db.select({ id: posts.id }).from(posts).where(eq(posts.userId, users.id))))
        .toSQL(),
    ),
    ltsel._lt_select_where(
      ltsel._lt_select_fields(base(tu), list([ltsch._lt_schema_field(tu, "id")])),
      ltsel._lt_select_exists(
        ltsel._lt_select_where(
          ltsel._lt_select_fields(base(tp), list([ltsch._lt_schema_field(tp, "id")])),
          ltexpr._lt_expr_eq(ltsch._lt_schema_col(tp, "user_id"), ltsch._lt_schema_col(tu, "id")),
        ),
      ),
    ),
  );

  check(
    "in subquery",
    fromDrizzle(
      db
        .select({ id: users.id })
        .from(users)
        .where(inArray(users.id, db.select({ userId: posts.userId }).from(posts)))
        .toSQL(),
    ),
    ltsel._lt_select_where(
      ltsel._lt_select_fields(base(tu), list([ltsch._lt_schema_field(tu, "id")])),
      ltsel._lt_select_inSubquery(
        ltsch._lt_schema_col(tu, "id"),
        ltsel._lt_select_fields(base(tp), list([ltsch._lt_schema_field(tp, "user_id")])),
      ),
    ),
  );

  const cteQuery = () =>
    ltsel._lt_select_where(
      ltsel._lt_select_fields(base(tu), list([ltsch._lt_schema_field(tu, "id")])),
      ltexpr._lt_expr_eq(ltsch._lt_schema_col(tu, "name"), ltexpr._lt_expr_str("a")),
    );
  const cte = db.$with("active").as(db.select({ id: users.id }).from(users).where(eq(users.name, "a")));

  check(
    "cte",
    fromDrizzle(db.with(cte).select({ id: cte.id }).from(cte).toSQL()),
    ltsel._lt_select_fields(
      ltsel._lt_select_from(
        ltsel._lt_select_withCte(ltdb._lt_db_select(lt), "active", cteQuery()),
        plain("active", list([pgInteger("id")])),
      ),
      list([ltexpr._lt_expr_rawSql(identifier("id"))]),
    ),
  );

  const other = () => ltsel._lt_select_fields(base(tp), list([ltsch._lt_schema_field(tp, "id")]));

  check(
    "union",
    fromDrizzle(db.select({ id: users.id }).from(users).union(db.select({ id: posts.id }).from(posts)).toSQL()),
    ltsel._lt_select_union(ltsel._lt_select_fields(base(tu), list([ltsch._lt_schema_field(tu, "id")])), other()),
  );

  check(
    "union all",
    fromDrizzle(db.select({ id: users.id }).from(users).unionAll(db.select({ id: posts.id }).from(posts)).toSQL()),
    ltsel._lt_select_unionAll(ltsel._lt_select_fields(base(tu), list([ltsch._lt_schema_field(tu, "id")])), other()),
  );

  check(
    "intersect",
    fromDrizzle(db.select({ id: users.id }).from(users).intersect(db.select({ id: posts.id }).from(posts)).toSQL()),
    ltsel._lt_select_intersect(ltsel._lt_select_fields(base(tu), list([ltsch._lt_schema_field(tu, "id")])), other()),
  );

  check(
    "except",
    fromDrizzle(db.select({ id: users.id }).from(users).except(db.select({ id: posts.id }).from(posts)).toSQL()),
    ltsel._lt_select_exceptQuery(ltsel._lt_select_fields(base(tu), list([ltsch._lt_schema_field(tu, "id")])), other()),
  );

  check(
    "union with order and limit",
    fromDrizzle(
      db
        .select({ id: users.id })
        .from(users)
        .union(db.select({ id: posts.id }).from(posts))
        .orderBy(asc(users.id))
        .limit(2)
        .toSQL(),
    ),
    ltsel._lt_select_limit(
      ltsel._lt_select_orderBy(
        ltsel._lt_select_union(ltsel._lt_select_fields(base(tu), list([ltsch._lt_schema_field(tu, "id")])), other()),
        list([ltexpr._lt_expr_asc(ltsch._lt_schema_field(tu, "id"))]),
      ),
      2n,
    ),
  );

  check(
    "cte with union",
    fromDrizzle(
      db
        .with(cte)
        .select({ id: users.id })
        .from(users)
        .union(db.select({ id: posts.id }).from(posts))
        .toSQL(),
    ),
    ltsel._lt_select_union(
      ltsel._lt_select_withCte(
        ltsel._lt_select_fields(base(tu), list([ltsch._lt_schema_field(tu, "id")])),
        "active",
        cteQuery(),
      ),
      other(),
    ),
  );
});

describe("dml", () => {
  const users = pgTable("users", { id: serial("id"), name: text("name"), age: integer("age") });
  const t = plain("users", list([ltSerial("id"), ltText("name"), pgInteger("age")]));
  const db = new (PgDatabase as any)(new PgDialect(), {});
  const lt = ltdb._lt_db_create(postgres());
  const unwrap = (result: any): Outcome => {
    if (result.tag === "err") {
      throw new Error(`build failed: ${result.values[0]?.tag}`);
    }
    return fromLt(result.values[0]);
  };
  const check = (name: string, expected: Outcome, result: any) => {
    diff(name, expected, unwrap(result));
  };
  const assign = (column: string, value: ltexpr._lt_expr_Expr) => ltsch._lt_schema_assign(column, value);

  check(
    "insert fills omitted columns with default",
    fromDrizzle(db.insert(users).values({ name: "a", age: 3 }).toSQL()),
    ltins._lt_insert_build(
      ltins._lt_insert_values(
        ltdb._lt_db_insert(lt, t),
        list([assign("name", ltexpr._lt_expr_str("a")), assign("age", ltexpr._lt_expr_int(3n))]),
      ),
    ),
  );

  check(
    "multi-row insert",
    fromDrizzle(db.insert(users).values([{ name: "a", age: 3 }, { name: "b", age: 4 }]).toSQL()),
    ltins._lt_insert_build(
      ltins._lt_insert_valuesMany(
        ltdb._lt_db_insert(lt, t),
        list([
          list([assign("name", ltexpr._lt_expr_str("a")), assign("age", ltexpr._lt_expr_int(3n))]),
          list([assign("name", ltexpr._lt_expr_str("b")), assign("age", ltexpr._lt_expr_int(4n))]),
        ]),
      ),
    ),
  );

  check(
    "insert returning every column",
    fromDrizzle(db.insert(users).values({ name: "a" }).returning().toSQL()),
    ltins._lt_insert_build(
      ltins._lt_insert_returningAllColumns(
        ltins._lt_insert_values(ltdb._lt_db_insert(lt, t), list([assign("name", ltexpr._lt_expr_str("a"))])),
      ),
    ),
  );

  check(
    "insert returning a column",
    fromDrizzle(db.insert(users).values({ name: "a" }).returning({ id: users.id }).toSQL()),
    ltins._lt_insert_build(
      ltins._lt_insert_returning(
        ltins._lt_insert_values(ltdb._lt_db_insert(lt, t), list([assign("name", ltexpr._lt_expr_str("a"))])),
        list([ltsch._lt_schema_field(t, "id")]),
      ),
    ),
  );

  check(
    "on conflict do nothing",
    fromDrizzle(db.insert(users).values({ name: "a" }).onConflictDoNothing().toSQL()),
    ltins._lt_insert_build(
      ltins._lt_insert_onConflictDoNothing(
        ltins._lt_insert_values(ltdb._lt_db_insert(lt, t), list([assign("name", ltexpr._lt_expr_str("a"))])),
      ),
    ),
  );

  check(
    "on conflict target do nothing",
    fromDrizzle(db.insert(users).values({ name: "a" }).onConflictDoNothing({ target: users.id }).toSQL()),
    ltins._lt_insert_build(
      ltins._lt_insert_onConflictDoNothingTarget(
        ltins._lt_insert_values(ltdb._lt_db_insert(lt, t), list([assign("name", ltexpr._lt_expr_str("a"))])),
        list(["id"]),
      ),
    ),
  );

  check(
    "on conflict do update",
    fromDrizzle(
      db.insert(users).values({ name: "a" }).onConflictDoUpdate({ target: users.id, set: { name: "b" } }).toSQL(),
    ),
    ltins._lt_insert_build(
      ltins._lt_insert_onConflictDoUpdate(
        ltins._lt_insert_values(ltdb._lt_db_insert(lt, t), list([assign("name", ltexpr._lt_expr_str("a"))])),
        list(["id"]),
        list([assign("name", ltexpr._lt_expr_str("b"))]),
      ),
    ),
  );

  check(
    "update",
    fromDrizzle(db.update(users).set({ name: "x" }).where(eq(users.id, 1)).toSQL()),
    ltupd._lt_update_build(
      ltupd._lt_update_where(
        ltupd._lt_update_set(ltdb._lt_db_update(lt, t), list([assign("name", ltexpr._lt_expr_str("x"))])),
        ltexpr._lt_expr_eq(ltsch._lt_schema_col(t, "id"), ltexpr._lt_expr_int(1n)),
      ),
    ),
  );

  check(
    "update returning every column",
    fromDrizzle(db.update(users).set({ name: "x", age: 2 }).where(eq(users.id, 1)).returning().toSQL()),
    ltupd._lt_update_build(
      ltupd._lt_update_returningAllColumns(
        ltupd._lt_update_where(
          ltupd._lt_update_set(
            ltdb._lt_db_update(lt, t),
            list([assign("name", ltexpr._lt_expr_str("x")), assign("age", ltexpr._lt_expr_int(2n))]),
          ),
          ltexpr._lt_expr_eq(ltsch._lt_schema_col(t, "id"), ltexpr._lt_expr_int(1n)),
        ),
      ),
    ),
  );

  check(
    "delete",
    fromDrizzle(db.delete(users).where(eq(users.id, 1)).toSQL()),
    ltdel._lt_delete_build(
      ltdel._lt_delete_where(ltdb._lt_db_delete$(lt, t), ltexpr._lt_expr_eq(ltsch._lt_schema_col(t, "id"), ltexpr._lt_expr_int(1n))),
    ),
  );

  check(
    "delete returning a column",
    fromDrizzle(db.delete(users).where(eq(users.id, 1)).returning({ id: users.id }).toSQL()),
    ltdel._lt_delete_build(
      ltdel._lt_delete_returning(
        ltdel._lt_delete_where(ltdb._lt_db_delete$(lt, t), ltexpr._lt_expr_eq(ltsch._lt_schema_col(t, "id"), ltexpr._lt_expr_int(1n))),
        list([ltsch._lt_schema_field(t, "id")]),
      ),
    ),
  );
});

describe("mysql parity", () => {
  const users = mysqlTable("users", { id: myInt("id"), name: varchar("name", { length: 255 }), age: myInt("age") });
  const t = plain("users", list([ltMyInt("id"), ltMyVarchar("name", 255n), ltMyInt("age")]));
  const db = new (MySqlDatabase as any)(new MySqlDialect(), {});
  const d = mysqlDialect();
  const lt = ltdb._lt_db_create(d);
  const unwrap = (result: any): Outcome => {
    if (result.tag === "err") {
      throw new Error(`build failed: ${result.values[0]?.tag}`);
    }
    return fromLt(result.values[0]);
  };
  const check = (name: string, expected: Outcome, result: any) => {
    diff(name, expected, unwrap(result));
  };

  check(
    "select with limit",
    fromDrizzle(db.select({ id: users.id }).from(users).where(eq(users.id, 1)).limit(2).toSQL()),
    ltsel._lt_select_build(
      ltsel._lt_select_limit(
        ltsel._lt_select_where(ltsel._lt_select_fields(ltsel._lt_select_from(ltdb._lt_db_select(lt), t), list([ltsch._lt_schema_field(t, "id")])), ltexpr._lt_expr_eq(ltsch._lt_schema_col(t, "id"), ltexpr._lt_expr_int(1n))),
        2n,
      ),
    ),
  );

  check(
    "insert on duplicate key update",
    fromDrizzle(db.insert(users).values({ name: "a" }).onDuplicateKeyUpdate({ set: { name: "b" } }).toSQL()),
    ltins._lt_insert_build(
      ltins._lt_insert_onDuplicateKeyUpdate(
        ltins._lt_insert_values(ltdb._lt_db_insert(lt, t), list([ltsch._lt_schema_assign("name", ltexpr._lt_expr_str("a"))])),
        list([ltsch._lt_schema_assign("name", ltexpr._lt_expr_str("b"))]),
      ),
    ),
  );

  check(
    "update",
    fromDrizzle(db.update(users).set({ name: "x" }).where(eq(users.id, 1)).toSQL()),
    ltupd._lt_update_build(
      ltupd._lt_update_where(ltupd._lt_update_set(ltdb._lt_db_update(lt, t), list([ltsch._lt_schema_assign("name", ltexpr._lt_expr_str("x"))])), ltexpr._lt_expr_eq(ltsch._lt_schema_col(t, "id"), ltexpr._lt_expr_int(1n))),
    ),
  );

  check(
    "delete",
    fromDrizzle(db.delete(users).where(eq(users.id, 1)).toSQL()),
    ltdel._lt_delete_build(ltdel._lt_delete_where(ltdb._lt_db_delete$(lt, t), ltexpr._lt_expr_eq(ltsch._lt_schema_col(t, "id"), ltexpr._lt_expr_int(1n)))),
  );
});

describe("sqlite parity", () => {
  const users = sqliteTable("users", { id: sqInt("id"), name: sqText("name") });
  const t = plain("users", list([ltSqInt("id"), ltSqText("name")]));
  const db = new (BaseSQLiteDatabase as any)("sync", new SQLiteSyncDialect(), {});
  const d = sqliteDialect();
  const lt = ltdb._lt_db_create(d);
  const unwrap = (result: any): Outcome => {
    if (result.tag === "err") {
      throw new Error(`build failed: ${result.values[0]?.tag}`);
    }
    return fromLt(result.values[0]);
  };
  const check = (name: string, expected: Outcome, result: any) => {
    diff(name, expected, unwrap(result));
  };

  check(
    "select with limit",
    fromDrizzle(db.select({ id: users.id }).from(users).where(eq(users.id, 1)).limit(2).toSQL()),
    ltsel._lt_select_build(
      ltsel._lt_select_limit(
        ltsel._lt_select_where(ltsel._lt_select_fields(ltsel._lt_select_from(ltdb._lt_db_select(lt), t), list([ltsch._lt_schema_field(t, "id")])), ltexpr._lt_expr_eq(ltsch._lt_schema_col(t, "id"), ltexpr._lt_expr_int(1n))),
        2n,
      ),
    ),
  );

  check(
    "insert uses null for omitted columns",
    fromDrizzle(db.insert(users).values({ name: "a" }).onConflictDoNothing().toSQL()),
    ltins._lt_insert_build(
      ltins._lt_insert_onConflictDoNothing(
        ltins._lt_insert_values(ltdb._lt_db_insert(lt, t), list([ltsch._lt_schema_assign("name", ltexpr._lt_expr_str("a"))])),
      ),
    ),
  );

  check(
    "update",
    fromDrizzle(db.update(users).set({ name: "x" }).where(eq(users.id, 1)).toSQL()),
    ltupd._lt_update_build(
      ltupd._lt_update_where(ltupd._lt_update_set(ltdb._lt_db_update(lt, t), list([ltsch._lt_schema_assign("name", ltexpr._lt_expr_str("x"))])), ltexpr._lt_expr_eq(ltsch._lt_schema_col(t, "id"), ltexpr._lt_expr_int(1n))),
    ),
  );

  check(
    "delete",
    fromDrizzle(db.delete(users).where(eq(users.id, 1)).toSQL()),
    ltdel._lt_delete_build(ltdel._lt_delete_where(ltdb._lt_db_delete$(lt, t), ltexpr._lt_expr_eq(ltsch._lt_schema_col(t, "id"), ltexpr._lt_expr_int(1n)))),
  );
});

describe("selection shortcuts", () => {
  const users = pgTable("users", { id: serial("id") });
  const t = plain("users", list([ltSerial("id")]));
  const db = new (PgDatabase as any)(new PgDialect(), {});
  const lt = ltdb._lt_db_create(postgres());
  const builder = ltsel._lt_select_fields(
    ltsel._lt_select_from(ltdb._lt_db_select(lt), t),
    list([ltsch._lt_schema_field(t, "id")]),
  );
  const result = ltsel._lt_select_build(builder);
  if (result.tag === "err") {
    throw new Error(`build failed: ${result.values[0]?.tag}`);
  }

  diff(
    "renaming the selection key does not alias the column",
    fromDrizzle(db.select({ userId: users.id }).from(users).toSQL()),
    fromLt(result.values[0]),
  );
});

describe("set operators and dialect guards", () => {
  const users = pgTable("users", { id: serial("id"), name: text("name") });
  const posts = pgTable("posts", { id: serial("id") });
  const pgdb = new (PgDatabase as any)(new PgDialect(), {});
  const pgLt = ltdb._lt_db_create(postgres());
  const tu = plain("users", list([ltSerial("id"), ltText("name")]));
  const tp = plain("posts", list([ltSerial("id")]));

  const left = () => ltsel._lt_select_fields(ltsel._lt_select_from(ltdb._lt_db_select(pgLt), tu), list([ltsch._lt_schema_field(tu, "id")]));
  const right = () => ltsel._lt_select_fields(ltsel._lt_select_from(ltdb._lt_db_select(pgLt), tp), list([ltsch._lt_schema_field(tp, "id")]));
  const unwrap = (result: any): Outcome => {
    if (result.tag === "err") throw new Error(`build failed: ${result.values[0]?.tag}`);
    return fromLt(result.values[0]);
  };
  const check = (name: string, expected: Outcome, result: any) => diff(name, expected, unwrap(result));

  check(
    "chained set operators keep the earlier operand",
    fromDrizzle(
      pgdb
        .select({ id: users.id })
        .from(users)
        .union(pgdb.select({ id: posts.id }).from(posts))
        .intersect(pgdb.select({ id: users.id }).from(users))
        .toSQL(),
    ),
    ltsel._lt_select_build(ltsel._lt_select_intersect(ltsel._lt_select_union(left(), right()), left())),
  );

  check(
    "a limit on the left operand stays inside the set operand",
    fromDrizzle(
      pgdb
        .select({ id: users.id })
        .from(users)
        .limit(5)
        .union(pgdb.select({ id: posts.id }).from(posts))
        .toSQL(),
    ),
    ltsel._lt_select_build(ltsel._lt_select_union(ltsel._lt_select_limit(left(), 5n), right())),
  );

  check(
    "negative limit is dropped",
    fromDrizzle(pgdb.select({ id: users.id }).from(users).limit(-1).toSQL()),
    ltsel._lt_select_build(ltsel._lt_select_limit(left(), -1n)),
  );

  check(
    "zero offset is dropped",
    fromDrizzle(pgdb.select({ id: users.id }).from(users).offset(0).toSQL()),
    ltsel._lt_select_build(ltsel._lt_select_offset(left(), 0n)),
  );

  test("on duplicate key update is rejected outside mysql", () => {
    const result = ltins._lt_insert_build(
      ltins._lt_insert_onDuplicateKeyUpdate(
        ltins._lt_insert_values(ltdb._lt_db_insert(pgLt, tu), list([ltsch._lt_schema_assign("name", ltexpr._lt_expr_str("a"))])),
        list([ltsch._lt_schema_assign("name", ltexpr._lt_expr_str("b"))]),
      ),
    );
    expect(result.tag).toBe("err");
    expect((result as any).values[0]?.tag).toBe("Unsupported");
  });

  test("returning is rejected on mysql delete", () => {
    const result = ltdel._lt_delete_build(
      ltdel._lt_delete_returning(ltdel._lt_delete_setDialect(ltdel._lt_delete_create(tu), mysqlDialect()), list([ltsch._lt_schema_field(tu, "id")])),
    );
    expect(result.tag).toBe("err");
    expect((result as any).values[0]?.tag).toBe("Unsupported");
  });

  const sqUsers = sqliteTable("users", { id: sqInt("id") });
  const sqdb = new (BaseSQLiteDatabase as any)("sync", new SQLiteSyncDialect(), {});
  const sqLt = ltdb._lt_db_create(sqliteDialect());
  const sqT = plain("users", list([ltSqInt("id")]));
  const sqLeft = () => ltsel._lt_select_fields(ltsel._lt_select_from(ltdb._lt_db_select(sqLt), sqT), list([ltsch._lt_schema_field(sqT, "id")]));
  const sqNoDialect = () => ltsel._lt_select_fields(ltsel._lt_select_from(ltsel._lt_select_create(), sqT), list([ltsch._lt_schema_field(sqT, "id")]));

  check(
    "sqlite nested operand without a dialect",
    fromDrizzle(
      sqdb
        .select({ id: sqUsers.id })
        .from(sqUsers)
        .union(sqdb.select({ id: sqUsers.id }).from(sqUsers))
        .union(sqdb.select({ id: sqUsers.id }).from(sqUsers))
        .toSQL(),
    ),
    ltsel._lt_select_build(ltsel._lt_select_union(sqLeft(), ltsel._lt_select_union(sqNoDialect(), sqNoDialect()))),
  );

  const nUsers = pgTable("users", { id: serial("id"), name: text("name"), age: integer("age") });
  const ndb = new (PgDatabase as any)(new PgDialect(), {});
  const nlt = ltdb._lt_db_create(postgres());
  const nt = plain("users", list([ltSerial("id"), ltText("name"), pgInteger("age")]));

  check(
    "update emits assignments in table order",
    fromDrizzle(
      ndb.update(nUsers).set({ age: 2, name: "x" }).where(eq(nUsers.id, 1)).toSQL(),
    ),
    ltupd._lt_update_build(
      ltupd._lt_update_where(
        ltupd._lt_update_set(ltdb._lt_db_update(nlt, nt), list([ltsch._lt_schema_assign("age", ltexpr._lt_expr_int(2n)), ltsch._lt_schema_assign("name", ltexpr._lt_expr_str("x"))])),
        ltexpr._lt_expr_eq(ltsch._lt_schema_col(nt, "id"), ltexpr._lt_expr_int(1n)),
      ),
    ),
  );

  check(
    "conflict target and set keep drizzle order and separators",
    fromDrizzle(
      ndb
        .insert(nUsers)
        .values({ name: "a", age: 1 })
        .onConflictDoUpdate({ target: [nUsers.name, nUsers.age], set: { age: 2, name: "b" } })
        .toSQL(),
    ),
    ltins._lt_insert_build(
      ltins._lt_insert_onConflictDoUpdate(
        ltins._lt_insert_values(
          ltdb._lt_db_insert(nlt, nt),
          list([ltsch._lt_schema_assign("name", ltexpr._lt_expr_str("a")), ltsch._lt_schema_assign("age", ltexpr._lt_expr_int(1n))]),
        ),
        list(["name", "age"]),
        list([ltsch._lt_schema_assign("age", ltexpr._lt_expr_int(2n)), ltsch._lt_schema_assign("name", ltexpr._lt_expr_str("b"))]),
      ),
    ),
  );

  test("select without a source is rejected", () => {
    const result = ltsel._lt_select_build(ltsel._lt_select_fields(ltdb._lt_db_select(nlt), list([ltsch._lt_schema_field(nt, "id")])));
    expect(result.tag).toBe("err");
    expect((result as any).values[0]?.tag).toBe("MissingTable");
  });

  test("select column from a table outside the query is rejected", () => {
    const posts = plain("posts", list([ltSerial("id"), ltText("title")]));
    const result = ltsel._lt_select_build(
      ltsel._lt_select_fields(ltsel._lt_select_from(ltdb._lt_db_select(nlt), nt), list([ltsch._lt_schema_field(posts, "title")])),
    );
    expect(result.tag).toBe("err");
    expect((result as any).values[0]?.tag).toBe("UnknownTable");
  });

  test("public schema is dropped", () => {
    const pub = withSchema("users", "public", list([ltSerial("id")]));
    expect(sqlToQuery(postgres(), ltexpr._lt_expr_toSql(ltsch._lt_schema_col(pub, "id"))).sql).toBe('"users"."id"');
  });

  test("a single and/or item is not parenthesized", () => {
    expect(sqlToQuery(postgres(), ltsql._lt_sql_core_and(list([raw("a = 1")]))).sql).toBe("a = 1");
    expect(sqlToQuery(postgres(), ltsql._lt_sql_core_or(list([raw("a = 1")]))).sql).toBe("a = 1");
  });

  check(
    "sqlite set order by has no trailing space",
    fromDrizzle(
      sqdb
        .select({ id: sqUsers.id })
        .from(sqUsers)
        .union(sqdb.select({ id: sqUsers.id }).from(sqUsers))
        .orderBy(asc(sqUsers.id))
        .toSQL(),
    ),
    ltsel._lt_select_build(
      ltsel._lt_select_orderBy(ltsel._lt_select_union(sqLeft(), sqLeft()), list([ltexpr._lt_expr_asc(ltsch._lt_schema_field(sqT, "id"))])),
    ),
  );
});

if (recording) {
  const out = process.env.RECORD_ORACLE_PATH;
  if (!out) throw new Error("RECORD_ORACLE_PATH is required");
  await writeFile(out, `${JSON.stringify({ version: 1, cases: records }, null, 2)}\n`);
  console.log(`recorded ${records.length} differential case(s)`);
}
