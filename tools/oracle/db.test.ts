// Roundtrip gate for the v3 port: the SQL must also be accepted by a real
// server and return the expected rows.
//
// Run through drizzle/verify-db.sh (starts Postgres + MySQL via docker).
import { readFile } from "node:fs/promises";
import { flushRecords, recordSql } from "./db-record";
import { mysqlDriver, postgresDriver, type Driver } from "./drivers";
import { after as afterAll, describe, expect, test } from "./harness";

import { LList } from "../../generated/drizzle/typescript/_lingua_rt";
import * as ltdb from "../../generated/drizzle/typescript/src/db";
import * as ltdel from "../../generated/drizzle/typescript/src/delete";
import { mysql as mysqlDialect, postgres as postgresDialect } from "../../generated/drizzle/typescript/src/dialect";
import * as ltexpr from "../../generated/drizzle/typescript/src/expr";
import * as ltins from "../../generated/drizzle/typescript/src/insert";
import { int as myInt, varchar as myVarchar } from "../../generated/drizzle/typescript/src/mysql_core";
import { integer as pgInteger, serial, text } from "../../generated/drizzle/typescript/src/pg_core";
import * as ltsch from "../../generated/drizzle/typescript/src/schema";
import * as ltsel from "../../generated/drizzle/typescript/src/select";
import * as ltupd from "../../generated/drizzle/typescript/src/update";
import type { Value } from "../../generated/drizzle/typescript/src/value";

afterAll(flushRecords);

const enabled = process.env.DB_TESTS === "1";
const describeDb = enabled ? describe : describe.skip;

const PG_URL =
  process.env.LT_DRIZZLE_PG_URL ?? "postgres://gntrees:gntrees@127.0.0.1:5433/gntrees_test";
const MYSQL_URL =
  process.env.LT_DRIZZLE_MYSQL_URL ?? "mysql://gntrees:gntrees@127.0.0.1:3307/gntrees_test";

function list<T>(items: T[]): LList<T> {
  return new LList<T>(items);
}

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
      throw new Error(`unsupported value tag ${value.tag}`);
  }
}

type Query = { sql: string; params: unknown[] };

function unwrap(result: any): Query {
  if (result.tag === "err") {
    throw new Error(`build failed: ${result.values[0]?.tag}`);
  }
  const rendered = result.values[0];
  return { sql: rendered.sql, params: rendered.params.items.map(native) };
}

async function applyDdl(sql: Driver, path: string): Promise<void> {
  const text = await readFile(path, "utf8");
  const body = text
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n");
  for (const statement of body.split(";")) {
    if (statement.trim().length > 0) {
      await sql.unsafe(statement);
    }
  }
}

const pgTable = ltsch.plain(
  "lt_drizzle_users",
  list([serial("id"), text("name"), pgInteger("age")]),
);
const myTable = ltsch.plain(
  "lt_drizzle_users",
  list([myInt("id"), myVarchar("name", 255n), myInt("age")]),
);

function insertRows(db: ltdb.Db, table: ltsch.Table, rows: [string, number][]) {
  return ltins.build(
    ltins.valuesMany(
      ltdb.insert(db, table),
      list(
        rows.map(([name, age]) =>
          list([
            ltsch.assign("name", ltexpr.str(name)),
            ltsch.assign("age", ltexpr.int(BigInt(age))),
          ]),
        ),
      ),
    ),
  );
}

describeDb("postgres roundtrip", () => {
  const sql = recordSql(postgresDriver(PG_URL));
  const db = ltdb.create(postgresDialect());

  afterAll(async () => {
    await sql.close();
  });

  test("insert, select, update, delete", async () => {
    await applyDdl(sql, "drizzle/parity/ddl/postgres.sql");

    const inserted = unwrap(
      ltins.build(
        ltins.returningAllColumns(
          ltins.valuesMany(
            ltdb.insert(db, pgTable),
            list([
              list([ltsch.assign("name", ltexpr.str("ana")), ltsch.assign("age", ltexpr.int(30n))]),
              list([ltsch.assign("name", ltexpr.str("budi")), ltsch.assign("age", ltexpr.int(17n))]),
            ]),
          ),
        ),
      ),
    );
    const rows = (await sql.unsafe(inserted.sql, inserted.params)) as { name: string }[];
    expect(rows.map((row) => row.name)).toEqual(["ana", "budi"]);

    const selected = unwrap(
      ltsel.build(
        ltsel.orderBy(
          ltsel.where(
            ltsel.fields(
              ltsel.from(ltdb.select(db), pgTable),
              list([ltsch.field(pgTable, "name")]),
            ),
            ltexpr.gte(ltsch.col(pgTable, "age"), ltexpr.int(18n)),
          ),
          list([ltexpr.asc(ltsch.col(pgTable, "name"))]),
        ),
      ),
    );
    const found = (await sql.unsafe(selected.sql, selected.params)) as { name: string }[];
    expect(found.map((row) => row.name)).toEqual(["ana"]);

    const updated = unwrap(
      ltupd.build(
        ltupd.returningAllColumns(
          ltupd.where(
            ltupd.set(ltdb.update(db, pgTable), list([ltsch.assign("age", ltexpr.int(18n))])),
            ltexpr.eq(ltsch.col(pgTable, "name"), ltexpr.str("budi")),
          ),
        ),
      ),
    );
    const updatedRows = (await sql.unsafe(updated.sql, updated.params)) as { age: number }[];
    expect(updatedRows.map((row) => row.age)).toEqual([18]);

    const deleted = unwrap(
      ltdel.build(
        ltdel.where(
          ltdb.delete_(db, pgTable),
          ltexpr.eq(ltsch.col(pgTable, "name"), ltexpr.str("ana")),
        ),
      ),
    );
    await sql.unsafe(deleted.sql, deleted.params);
    const remaining = (await sql.unsafe(`select "name" from "lt_drizzle_users" order by "name"`)) as {
      name: string;
    }[];
    expect(remaining.map((row) => row.name)).toEqual(["budi"]);
  });
});

describeDb("mysql roundtrip", () => {
  const sql = recordSql(mysqlDriver(MYSQL_URL));
  const db = ltdb.create(mysqlDialect());

  afterAll(async () => {
    await sql.close();
  });

  test("insert, select, delete", async () => {
    await applyDdl(sql, "drizzle/parity/ddl/mysql.sql");

    const inserted = unwrap(insertRows(db, myTable, [["ana", 30]]));
    await sql.unsafe(inserted.sql, inserted.params);

    const selected = unwrap(
      ltsel.build(
        ltsel.where(
          ltsel.fields(
            ltsel.from(ltdb.select(db), myTable),
            list([ltsch.field(myTable, "name")]),
          ),
          ltexpr.gt(ltsch.col(myTable, "age"), ltexpr.int(18n)),
        ),
      ),
    );
    const found = (await sql.unsafe(selected.sql, selected.params)) as { name: string }[];
    expect(found.map((row) => row.name)).toEqual(["ana"]);

    const deleted = unwrap(
      ltdel.build(
        ltdel.where(
          ltdb.delete_(db, myTable),
          ltexpr.eq(ltsch.col(myTable, "name"), ltexpr.str("ana")),
        ),
      ),
    );
    await sql.unsafe(deleted.sql, deleted.params);
  });
});
