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

import { LList } from "../../generated/drizzle/typescript/_lingua_rt";
import { mysql, postgres, sqlToQuery } from "../../generated/drizzle/typescript/src/dialect";
import { append, bool, float, identifier, int, nullValue, param, raw, str } from "../../generated/drizzle/typescript/src/sql_core";
import type { Sql } from "../../generated/drizzle/typescript/src/sql_core";
import { Value } from "../../generated/drizzle/typescript/src/value";


import * as ltsql from "../../generated/drizzle/typescript/src/sql_core";
import * as lttag from "../../generated/drizzle/typescript/src/sql_tag";
import * as ltsel from "../../generated/drizzle/typescript/src/select";
import * as ltsch from "../../generated/drizzle/typescript/src/schema";
import * as ltexpr from "../../generated/drizzle/typescript/src/expr";
import * as ltins from "../../generated/drizzle/typescript/src/insert";
import * as ltupd from "../../generated/drizzle/typescript/src/update";
import * as ltdel from "../../generated/drizzle/typescript/src/delete";
import * as ltdb from "../../generated/drizzle/typescript/src/db";
import { col, plain, ref, withAlias, withSchema, withSchemaAlias } from "../../generated/drizzle/typescript/src/schema";
import { integer as pgInteger, serial as ltSerial, text as ltText } from "../../generated/drizzle/typescript/src/pg_core";
import { int as ltMyInt, varchar as ltMyVarchar } from "../../generated/drizzle/typescript/src/mysql_core";
import { integer as ltSqInt, text as ltSqText } from "../../generated/drizzle/typescript/src/sqlite_core";
import { mysql as mysqlDialect, sqlite as sqliteDialect } from "../../generated/drizzle/typescript/src/dialect";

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
    case "Float":
      return value.values[0];
    default:
      throw new Error(`unsupported value tag in a flat parameter: ${value.tag}`);
  }
}

function fromLt(rendered: { sql: string; params: { items: readonly Value[] } }): Outcome {
  return { sql: rendered.sql, params: rendered.params.items.map(native) };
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

function list<T>(items: T[]): LList<T> {
  return new LList<T>(items);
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
        lttag.sql(
          list(["select ", ", ", ", ", ", ", ", ", ", ", ""]),
          list([
            Value.Int(1n),
            Value.Bool(true),
            Value.Bool(false),
            Value.Null,
            Value.Float(2.5),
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
        cat(raw("select "), int(1n), raw(", "), float(2.5), raw(", "), bool(true), raw(", "), nullValue(), raw(", "), str("x")),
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
    fromLt(sqlToQuery(postgres(), ltexpr.toSql(col(usersTable, "id")))),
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
    fromLt(sqlToQuery(postgres(), ltexpr.toSql(col(aliasedTable, "id")))),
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
    fromLt(sqlToQuery(postgres(), ltexpr.toSql(col(accountsTable, "account_id")))),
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
        ltsel.toSql(
          ltsel.fields(
            ltsel.from(ltdb.select(ltdb.create(postgres())), aliasedAccounts),
            list([ltsch.field(aliasedAccounts, "account_id")]),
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
  const lt = ltdb.create(postgres());
  const q = () => ltsel.from(ltdb.select(lt), t);
  const build = (builder: ReturnType<typeof q>): Outcome => {
    const result = ltsel.build(builder);
    if (result.tag === "err") {
      throw new Error(`build failed: ${result.values[0]?.tag}`);
    }
    return fromLt(result.values[0]);
  };
  const check = (name: string, expected: Outcome, builder: ReturnType<typeof q>) => {
    diff(name, expected, build(builder));
  };
  const c = (name: string) => ltsch.col(t, name);
  const f = (name: string) => ltsch.field(t, name);

  check(
    "single column is unqualified",
    fromDrizzle(db.select({ id: users.id }).from(users).toSQL()),
    ltsel.fields(q(), list([f("id")])),
  );

  check(
    "empty selection means every column",
    fromDrizzle(db.select().from(users).toSQL()),
    q(),
  );

  check(
    "where equality",
    fromDrizzle(db.select({ id: users.id }).from(users).where(eq(users.id, 1)).toSQL()),
    ltsel.where(ltsel.fields(q(), list([f("id")])), ltexpr.eq(c("id"), ltexpr.int(1n))),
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
    ltsel.where(
      ltsel.fields(q(), list([f("id")])),
      ltexpr.and(
        list([
          ltexpr.eq(c("name"), ltexpr.str("a")),
          ltexpr.or(list([ltexpr.gt(c("age"), ltexpr.int(18n)), ltexpr.isNull(c("age"))])),
        ]),
      ),
    ),
  );

  check(
    "not has no parentheses",
    fromDrizzle(db.select({ id: users.id }).from(users).where(not(eq(users.id, 1))).toSQL()),
    ltsel.where(ltsel.fields(q(), list([f("id")])), ltexpr.not(ltexpr.eq(c("id"), ltexpr.int(1n)))),
  );

  check(
    "ne uses <>",
    fromDrizzle(db.select({ id: users.id }).from(users).where(ne(users.id, 1)).toSQL()),
    ltsel.where(ltsel.fields(q(), list([f("id")])), ltexpr.ne(c("id"), ltexpr.int(1n))),
  );

  check(
    "in list",
    fromDrizzle(db.select({ id: users.id }).from(users).where(inArray(users.id, [1, 2, 3])).toSQL()),
    ltsel.where(
      ltsel.fields(q(), list([f("id")])),
      ltexpr.inList(c("id"), list([ltexpr.int(1n), ltexpr.int(2n), ltexpr.int(3n)])),
    ),
  );

  check(
    "empty in list becomes false",
    fromDrizzle(db.select({ id: users.id }).from(users).where(inArray(users.id, [])).toSQL()),
    ltsel.where(ltsel.fields(q(), list([f("id")])), ltexpr.inList(c("id"), list([]))),
  );

  check(
    "empty not-in list becomes true",
    fromDrizzle(db.select({ id: users.id }).from(users).where(notInArray(users.id, [])).toSQL()),
    ltsel.where(ltsel.fields(q(), list([f("id")])), ltexpr.notInList(c("id"), list([]))),
  );

  check(
    "is not null",
    fromDrizzle(db.select({ id: users.id }).from(users).where(isNotNull(users.age)).toSQL()),
    ltsel.where(ltsel.fields(q(), list([f("id")])), ltexpr.isNotNull(c("age"))),
  );

  check(
    "between",
    fromDrizzle(db.select({ id: users.id }).from(users).where(between(users.age, 1, 10)).toSQL()),
    ltsel.where(
      ltsel.fields(q(), list([f("id")])),
      ltexpr.between(c("age"), ltexpr.int(1n), ltexpr.int(10n)),
    ),
  );

  check(
    "not between",
    fromDrizzle(db.select({ id: users.id }).from(users).where(notBetween(users.age, 1, 10)).toSQL()),
    ltsel.where(
      ltsel.fields(q(), list([f("id")])),
      ltexpr.notBetween(c("age"), ltexpr.int(1n), ltexpr.int(10n)),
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
    ltsel.where(
      ltsel.fields(q(), list([f("id")])),
      ltexpr.and(
        list([
          ltexpr.like(c("name"), ltexpr.str("A%")),
          ltexpr.notLike(c("name"), ltexpr.str("B%")),
          ltexpr.ilike(c("name"), ltexpr.str("a%")),
          ltexpr.notIlike(c("name"), ltexpr.str("b%")),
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
    ltsel.offset(
      ltsel.limit(
        ltsel.orderBy(
          ltsel.fields(q(), list([f("id")])),
          list([ltexpr.asc(c("name")), ltexpr.desc(c("id"))]),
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
    ltsel.having(
      ltsel.groupBy(
        ltsel.fields(q(), list([f("age"), ltexpr.countAll()])),
        list([c("age")]),
      ),
      ltexpr.gt(ltexpr.countAll(), ltexpr.int(1n)),
    ),
  );

  check(
    "sum over an unqualified field",
    fromDrizzle(db.select({ s: sum(users.age) }).from(users).toSQL()),
    ltsel.fields(q(), list([ltexpr.sum(f("age"))])),
  );

  check(
    "distinct",
    fromDrizzle(db.selectDistinct({ id: users.id }).from(users).toSQL()),
    ltsel.distinct(ltsel.fields(q(), list([f("id")]))),
  );

  const aliased = alias(users, "u");
  const aliasedTable = withAlias("users", "u", list([ltSerial("id"), ltText("name"), pgInteger("age")]));

  check(
    "aliased from keeps the original name",
    fromDrizzle(db.select({ id: aliased.id }).from(aliased).toSQL()),
    ltsel.fields(
      ltsel.from(ltdb.select(lt), aliasedTable),
      list([ltsch.field(aliasedTable, "id")]),
    ),
  );
});

describe("joins, subqueries, ctes, and set operations", () => {
  const users = pgTable("users", { id: serial("id"), name: text("name") });
  const posts = pgTable("posts", { id: serial("id"), userId: integer("user_id"), title: text("title") });
  const tu = plain("users", list([ltSerial("id"), ltText("name")]));
  const tp = plain("posts", list([ltSerial("id"), pgInteger("user_id"), ltText("title")]));
  const db = new (PgDatabase as any)(new PgDialect(), {});
  const lt = ltdb.create(postgres());
  const base = (table: ReturnType<typeof plain>) => ltsel.from(ltdb.select(lt), table);
  const build = (builder: ReturnType<typeof base>): Outcome => {
    const result = ltsel.build(builder);
    if (result.tag === "err") {
      throw new Error(`build failed: ${result.values[0]?.tag}`);
    }
    return fromLt(result.values[0]);
  };
  const check = (name: string, expected: Outcome, builder: ReturnType<typeof base>) => {
    diff(name, expected, build(builder));
  };
  const on = () => ltexpr.eq(ltsch.col(tu, "id"), ltsch.col(tp, "user_id"));

  check(
    "left join",
    fromDrizzle(db.select({ id: users.id }).from(users).leftJoin(posts, eq(users.id, posts.userId)).toSQL()),
    ltsel.leftJoin(ltsel.fields(base(tu), list([ltsch.field(tu, "id")])), tp, on()),
  );

  check(
    "inner join",
    fromDrizzle(db.select({ id: users.id }).from(users).innerJoin(posts, eq(users.id, posts.userId)).toSQL()),
    ltsel.innerJoin(ltsel.fields(base(tu), list([ltsch.field(tu, "id")])), tp, on()),
  );

  check(
    "right join",
    fromDrizzle(db.select({ id: users.id }).from(users).rightJoin(posts, eq(users.id, posts.userId)).toSQL()),
    ltsel.rightJoin(ltsel.fields(base(tu), list([ltsch.field(tu, "id")])), tp, on()),
  );

  check(
    "full join",
    fromDrizzle(db.select({ id: users.id }).from(users).fullJoin(posts, eq(users.id, posts.userId)).toSQL()),
    ltsel.fullJoin(ltsel.fields(base(tu), list([ltsch.field(tu, "id")])), tp, on()),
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
    ltsel.limit(
      ltsel.orderBy(
        ltsel.leftJoin(ltsel.fields(base(tu), list([ltsch.field(tu, "id")])), tp, on()),
        list([ltexpr.asc(ltsch.col(tu, "id"))]),
      ),
      1n,
    ),
  );

  const subInner = () =>
    ltsel.fields(base(tu), list([ltsch.field(tu, "id"), ltsch.field(tu, "name")]));
  const subquery = db.select({ id: users.id, name: users.name }).from(users).as("s");

  check(
    "subquery in from",
    fromDrizzle(db.select({ id: subquery.id }).from(subquery).toSQL()),
    ltsel.fields(ltsel.fromSubquery(ltdb.select(lt), subInner(), "s"), list([ltexpr.rawSql(identifier("id"))])),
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
    ltsel.where(
      ltsel.fields(base(tu), list([ltsch.field(tu, "id")])),
      ltsel.exists(
        ltsel.where(
          ltsel.fields(base(tp), list([ltsch.field(tp, "id")])),
          ltexpr.eq(ltsch.col(tp, "user_id"), ltsch.col(tu, "id")),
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
    ltsel.where(
      ltsel.fields(base(tu), list([ltsch.field(tu, "id")])),
      ltsel.inSubquery(
        ltsch.col(tu, "id"),
        ltsel.fields(base(tp), list([ltsch.field(tp, "user_id")])),
      ),
    ),
  );

  const cteQuery = () =>
    ltsel.where(
      ltsel.fields(base(tu), list([ltsch.field(tu, "id")])),
      ltexpr.eq(ltsch.col(tu, "name"), ltexpr.str("a")),
    );
  const cte = db.$with("active").as(db.select({ id: users.id }).from(users).where(eq(users.name, "a")));

  check(
    "cte",
    fromDrizzle(db.with(cte).select({ id: cte.id }).from(cte).toSQL()),
    ltsel.fields(
      ltsel.from(
        ltsel.withCte(ltdb.select(lt), "active", cteQuery()),
        plain("active", list([pgInteger("id")])),
      ),
      list([ltexpr.rawSql(identifier("id"))]),
    ),
  );

  const other = () => ltsel.fields(base(tp), list([ltsch.field(tp, "id")]));

  check(
    "union",
    fromDrizzle(db.select({ id: users.id }).from(users).union(db.select({ id: posts.id }).from(posts)).toSQL()),
    ltsel.union(ltsel.fields(base(tu), list([ltsch.field(tu, "id")])), other()),
  );

  check(
    "union all",
    fromDrizzle(db.select({ id: users.id }).from(users).unionAll(db.select({ id: posts.id }).from(posts)).toSQL()),
    ltsel.unionAll(ltsel.fields(base(tu), list([ltsch.field(tu, "id")])), other()),
  );

  check(
    "intersect",
    fromDrizzle(db.select({ id: users.id }).from(users).intersect(db.select({ id: posts.id }).from(posts)).toSQL()),
    ltsel.intersect(ltsel.fields(base(tu), list([ltsch.field(tu, "id")])), other()),
  );

  check(
    "except",
    fromDrizzle(db.select({ id: users.id }).from(users).except(db.select({ id: posts.id }).from(posts)).toSQL()),
    ltsel.exceptQuery(ltsel.fields(base(tu), list([ltsch.field(tu, "id")])), other()),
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
    ltsel.limit(
      ltsel.orderBy(
        ltsel.union(ltsel.fields(base(tu), list([ltsch.field(tu, "id")])), other()),
        list([ltexpr.asc(ltsch.field(tu, "id"))]),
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
    ltsel.union(
      ltsel.withCte(
        ltsel.fields(base(tu), list([ltsch.field(tu, "id")])),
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
  const lt = ltdb.create(postgres());
  const unwrap = (result: any): Outcome => {
    if (result.tag === "err") {
      throw new Error(`build failed: ${result.values[0]?.tag}`);
    }
    return fromLt(result.values[0]);
  };
  const check = (name: string, expected: Outcome, result: any) => {
    diff(name, expected, unwrap(result));
  };
  const assign = (column: string, value: ltexpr.Expr) => ltsch.assign(column, value);

  check(
    "insert fills omitted columns with default",
    fromDrizzle(db.insert(users).values({ name: "a", age: 3 }).toSQL()),
    ltins.build(
      ltins.values(
        ltdb.insert(lt, t),
        list([assign("name", ltexpr.str("a")), assign("age", ltexpr.int(3n))]),
      ),
    ),
  );

  check(
    "multi-row insert",
    fromDrizzle(db.insert(users).values([{ name: "a", age: 3 }, { name: "b", age: 4 }]).toSQL()),
    ltins.build(
      ltins.valuesMany(
        ltdb.insert(lt, t),
        list([
          list([assign("name", ltexpr.str("a")), assign("age", ltexpr.int(3n))]),
          list([assign("name", ltexpr.str("b")), assign("age", ltexpr.int(4n))]),
        ]),
      ),
    ),
  );

  check(
    "insert returning every column",
    fromDrizzle(db.insert(users).values({ name: "a" }).returning().toSQL()),
    ltins.build(
      ltins.returningAllColumns(
        ltins.values(ltdb.insert(lt, t), list([assign("name", ltexpr.str("a"))])),
      ),
    ),
  );

  check(
    "insert returning a column",
    fromDrizzle(db.insert(users).values({ name: "a" }).returning({ id: users.id }).toSQL()),
    ltins.build(
      ltins.returning(
        ltins.values(ltdb.insert(lt, t), list([assign("name", ltexpr.str("a"))])),
        list([ltsch.field(t, "id")]),
      ),
    ),
  );

  check(
    "on conflict do nothing",
    fromDrizzle(db.insert(users).values({ name: "a" }).onConflictDoNothing().toSQL()),
    ltins.build(
      ltins.onConflictDoNothing(
        ltins.values(ltdb.insert(lt, t), list([assign("name", ltexpr.str("a"))])),
      ),
    ),
  );

  check(
    "on conflict target do nothing",
    fromDrizzle(db.insert(users).values({ name: "a" }).onConflictDoNothing({ target: users.id }).toSQL()),
    ltins.build(
      ltins.onConflictDoNothingTarget(
        ltins.values(ltdb.insert(lt, t), list([assign("name", ltexpr.str("a"))])),
        list(["id"]),
      ),
    ),
  );

  check(
    "on conflict do update",
    fromDrizzle(
      db.insert(users).values({ name: "a" }).onConflictDoUpdate({ target: users.id, set: { name: "b" } }).toSQL(),
    ),
    ltins.build(
      ltins.onConflictDoUpdate(
        ltins.values(ltdb.insert(lt, t), list([assign("name", ltexpr.str("a"))])),
        list(["id"]),
        list([assign("name", ltexpr.str("b"))]),
      ),
    ),
  );

  check(
    "update",
    fromDrizzle(db.update(users).set({ name: "x" }).where(eq(users.id, 1)).toSQL()),
    ltupd.build(
      ltupd.where(
        ltupd.set(ltdb.update(lt, t), list([assign("name", ltexpr.str("x"))])),
        ltexpr.eq(ltsch.col(t, "id"), ltexpr.int(1n)),
      ),
    ),
  );

  check(
    "update returning every column",
    fromDrizzle(db.update(users).set({ name: "x", age: 2 }).where(eq(users.id, 1)).returning().toSQL()),
    ltupd.build(
      ltupd.returningAllColumns(
        ltupd.where(
          ltupd.set(
            ltdb.update(lt, t),
            list([assign("name", ltexpr.str("x")), assign("age", ltexpr.int(2n))]),
          ),
          ltexpr.eq(ltsch.col(t, "id"), ltexpr.int(1n)),
        ),
      ),
    ),
  );

  check(
    "delete",
    fromDrizzle(db.delete(users).where(eq(users.id, 1)).toSQL()),
    ltdel.build(
      ltdel.where(ltdb.delete_(lt, t), ltexpr.eq(ltsch.col(t, "id"), ltexpr.int(1n))),
    ),
  );

  check(
    "delete returning a column",
    fromDrizzle(db.delete(users).where(eq(users.id, 1)).returning({ id: users.id }).toSQL()),
    ltdel.build(
      ltdel.returning(
        ltdel.where(ltdb.delete_(lt, t), ltexpr.eq(ltsch.col(t, "id"), ltexpr.int(1n))),
        list([ltsch.field(t, "id")]),
      ),
    ),
  );
});

describe("mysql parity", () => {
  const users = mysqlTable("users", { id: myInt("id"), name: varchar("name", { length: 255 }), age: myInt("age") });
  const t = plain("users", list([ltMyInt("id"), ltMyVarchar("name", 255n), ltMyInt("age")]));
  const db = new (MySqlDatabase as any)(new MySqlDialect(), {});
  const d = mysqlDialect();
  const lt = ltdb.create(d);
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
    ltsel.build(
      ltsel.limit(
        ltsel.where(ltsel.fields(ltsel.from(ltdb.select(lt), t), list([ltsch.field(t, "id")])), ltexpr.eq(ltsch.col(t, "id"), ltexpr.int(1n))),
        2n,
      ),
    ),
  );

  check(
    "insert on duplicate key update",
    fromDrizzle(db.insert(users).values({ name: "a" }).onDuplicateKeyUpdate({ set: { name: "b" } }).toSQL()),
    ltins.build(
      ltins.onDuplicateKeyUpdate(
        ltins.values(ltdb.insert(lt, t), list([ltsch.assign("name", ltexpr.str("a"))])),
        list([ltsch.assign("name", ltexpr.str("b"))]),
      ),
    ),
  );

  check(
    "update",
    fromDrizzle(db.update(users).set({ name: "x" }).where(eq(users.id, 1)).toSQL()),
    ltupd.build(
      ltupd.where(ltupd.set(ltdb.update(lt, t), list([ltsch.assign("name", ltexpr.str("x"))])), ltexpr.eq(ltsch.col(t, "id"), ltexpr.int(1n))),
    ),
  );

  check(
    "delete",
    fromDrizzle(db.delete(users).where(eq(users.id, 1)).toSQL()),
    ltdel.build(ltdel.where(ltdb.delete_(lt, t), ltexpr.eq(ltsch.col(t, "id"), ltexpr.int(1n)))),
  );
});

describe("sqlite parity", () => {
  const users = sqliteTable("users", { id: sqInt("id"), name: sqText("name") });
  const t = plain("users", list([ltSqInt("id"), ltSqText("name")]));
  const db = new (BaseSQLiteDatabase as any)("sync", new SQLiteSyncDialect(), {});
  const d = sqliteDialect();
  const lt = ltdb.create(d);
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
    ltsel.build(
      ltsel.limit(
        ltsel.where(ltsel.fields(ltsel.from(ltdb.select(lt), t), list([ltsch.field(t, "id")])), ltexpr.eq(ltsch.col(t, "id"), ltexpr.int(1n))),
        2n,
      ),
    ),
  );

  check(
    "insert uses null for omitted columns",
    fromDrizzle(db.insert(users).values({ name: "a" }).onConflictDoNothing().toSQL()),
    ltins.build(
      ltins.onConflictDoNothing(
        ltins.values(ltdb.insert(lt, t), list([ltsch.assign("name", ltexpr.str("a"))])),
      ),
    ),
  );

  check(
    "update",
    fromDrizzle(db.update(users).set({ name: "x" }).where(eq(users.id, 1)).toSQL()),
    ltupd.build(
      ltupd.where(ltupd.set(ltdb.update(lt, t), list([ltsch.assign("name", ltexpr.str("x"))])), ltexpr.eq(ltsch.col(t, "id"), ltexpr.int(1n))),
    ),
  );

  check(
    "delete",
    fromDrizzle(db.delete(users).where(eq(users.id, 1)).toSQL()),
    ltdel.build(ltdel.where(ltdb.delete_(lt, t), ltexpr.eq(ltsch.col(t, "id"), ltexpr.int(1n)))),
  );
});

describe("selection shortcuts", () => {
  const users = pgTable("users", { id: serial("id") });
  const t = plain("users", list([ltSerial("id")]));
  const db = new (PgDatabase as any)(new PgDialect(), {});
  const lt = ltdb.create(postgres());
  const builder = ltsel.fields(
    ltsel.from(ltdb.select(lt), t),
    list([ltsch.field(t, "id")]),
  );
  const result = ltsel.build(builder);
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
  const pgLt = ltdb.create(postgres());
  const tu = plain("users", list([ltSerial("id"), ltText("name")]));
  const tp = plain("posts", list([ltSerial("id")]));

  const left = () => ltsel.fields(ltsel.from(ltdb.select(pgLt), tu), list([ltsch.field(tu, "id")]));
  const right = () => ltsel.fields(ltsel.from(ltdb.select(pgLt), tp), list([ltsch.field(tp, "id")]));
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
    ltsel.build(ltsel.intersect(ltsel.union(left(), right()), left())),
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
    ltsel.build(ltsel.union(ltsel.limit(left(), 5n), right())),
  );

  check(
    "negative limit is dropped",
    fromDrizzle(pgdb.select({ id: users.id }).from(users).limit(-1).toSQL()),
    ltsel.build(ltsel.limit(left(), -1n)),
  );

  check(
    "zero offset is dropped",
    fromDrizzle(pgdb.select({ id: users.id }).from(users).offset(0).toSQL()),
    ltsel.build(ltsel.offset(left(), 0n)),
  );

  test("on duplicate key update is rejected outside mysql", () => {
    const result = ltins.build(
      ltins.onDuplicateKeyUpdate(
        ltins.values(ltdb.insert(pgLt, tu), list([ltsch.assign("name", ltexpr.str("a"))])),
        list([ltsch.assign("name", ltexpr.str("b"))]),
      ),
    );
    expect(result.tag).toBe("err");
    expect((result as any).values[0]?.tag).toBe("Unsupported");
  });

  test("returning is rejected on mysql delete", () => {
    const result = ltdel.build(
      ltdel.returning(ltdel.setDialect(ltdel.create(tu), mysqlDialect()), list([ltsch.field(tu, "id")])),
    );
    expect(result.tag).toBe("err");
    expect((result as any).values[0]?.tag).toBe("Unsupported");
  });

  const sqUsers = sqliteTable("users", { id: sqInt("id") });
  const sqdb = new (BaseSQLiteDatabase as any)("sync", new SQLiteSyncDialect(), {});
  const sqLt = ltdb.create(sqliteDialect());
  const sqT = plain("users", list([ltSqInt("id")]));
  const sqLeft = () => ltsel.fields(ltsel.from(ltdb.select(sqLt), sqT), list([ltsch.field(sqT, "id")]));
  const sqNoDialect = () => ltsel.fields(ltsel.from(ltsel.create(), sqT), list([ltsch.field(sqT, "id")]));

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
    ltsel.build(ltsel.union(sqLeft(), ltsel.union(sqNoDialect(), sqNoDialect()))),
  );

  const nUsers = pgTable("users", { id: serial("id"), name: text("name"), age: integer("age") });
  const ndb = new (PgDatabase as any)(new PgDialect(), {});
  const nlt = ltdb.create(postgres());
  const nt = plain("users", list([ltSerial("id"), ltText("name"), pgInteger("age")]));

  check(
    "update emits assignments in table order",
    fromDrizzle(
      ndb.update(nUsers).set({ age: 2, name: "x" }).where(eq(nUsers.id, 1)).toSQL(),
    ),
    ltupd.build(
      ltupd.where(
        ltupd.set(ltdb.update(nlt, nt), list([ltsch.assign("age", ltexpr.int(2n)), ltsch.assign("name", ltexpr.str("x"))])),
        ltexpr.eq(ltsch.col(nt, "id"), ltexpr.int(1n)),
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
    ltins.build(
      ltins.onConflictDoUpdate(
        ltins.values(
          ltdb.insert(nlt, nt),
          list([ltsch.assign("name", ltexpr.str("a")), ltsch.assign("age", ltexpr.int(1n))]),
        ),
        list(["name", "age"]),
        list([ltsch.assign("age", ltexpr.int(2n)), ltsch.assign("name", ltexpr.str("b"))]),
      ),
    ),
  );

  test("select without a source is rejected", () => {
    const result = ltsel.build(ltsel.fields(ltdb.select(nlt), list([ltsch.field(nt, "id")])));
    expect(result.tag).toBe("err");
    expect((result as any).values[0]?.tag).toBe("MissingTable");
  });

  test("select column from a table outside the query is rejected", () => {
    const posts = plain("posts", list([ltSerial("id"), ltText("title")]));
    const result = ltsel.build(
      ltsel.fields(ltsel.from(ltdb.select(nlt), nt), list([ltsch.field(posts, "title")])),
    );
    expect(result.tag).toBe("err");
    expect((result as any).values[0]?.tag).toBe("UnknownTable");
  });

  test("public schema is dropped", () => {
    const pub = withSchema("users", "public", list([ltSerial("id")]));
    expect(sqlToQuery(postgres(), ltexpr.toSql(ltsch.col(pub, "id"))).sql).toBe('"users"."id"');
  });

  test("a single and/or item is not parenthesized", () => {
    expect(sqlToQuery(postgres(), ltsql.and(list([raw("a = 1")]))).sql).toBe("a = 1");
    expect(sqlToQuery(postgres(), ltsql.or(list([raw("a = 1")]))).sql).toBe("a = 1");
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
    ltsel.build(
      ltsel.orderBy(ltsel.union(sqLeft(), sqLeft()), list([ltexpr.asc(ltsch.field(sqT, "id"))])),
    ),
  );
});

if (recording) {
  const out = process.env.RECORD_ORACLE_PATH;
  if (!out) throw new Error("RECORD_ORACLE_PATH is required");
  await writeFile(out, `${JSON.stringify({ version: 1, cases: records }, null, 2)}\n`);
  console.log(`recorded ${records.length} differential case(s)`);
}
