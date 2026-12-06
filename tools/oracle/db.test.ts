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
import { _lt_dialect_mysql as mysqlDialect, _lt_dialect_postgres as postgresDialect } from "../../generated/drizzle/typescript/src/dialect";
import * as ltexpr from "../../generated/drizzle/typescript/src/expr";
import * as ltins from "../../generated/drizzle/typescript/src/insert";
import { _lt_mysql_core_int as myInt, _lt_mysql_core_varchar as myVarchar } from "../../generated/drizzle/typescript/src/mysql_core";
import { _lt_pg_core_integer as pgInteger, _lt_pg_core_serial as serial, _lt_pg_core_text as text } from "../../generated/drizzle/typescript/src/pg_core";
import * as ltsch from "../../generated/drizzle/typescript/src/schema";
import * as ltsel from "../../generated/drizzle/typescript/src/select";
import * as ltupd from "../../generated/drizzle/typescript/src/update";
import type { _lt_value_Value as Value } from "../../generated/drizzle/typescript/src/value";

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

const pgTable = ltsch._lt_schema_plain(
  "lt_drizzle_users",
  list([serial("id"), text("name"), pgInteger("age")]),
);
const myTable = ltsch._lt_schema_plain(
  "lt_drizzle_users",
  list([myInt("id"), myVarchar("name", 255n), myInt("age")]),
);

function insertRows(db: ltdb._lt_db_Db, table: ltsch._lt_schema_Table, rows: [string, number][]) {
  return ltins._lt_insert_build(
    ltins._lt_insert_valuesMany(
      ltdb._lt_db_insert(db, table),
      list(
        rows.map(([name, age]) =>
          list([
            ltsch._lt_schema_assign("name", ltexpr._lt_expr_str(name)),
            ltsch._lt_schema_assign("age", ltexpr._lt_expr_int(BigInt(age))),
          ]),
        ),
      ),
    ),
  );
}

describeDb("postgres roundtrip", () => {
  const sql = recordSql(postgresDriver(PG_URL));
  const db = ltdb._lt_db_create(postgresDialect());

  afterAll(async () => {
    await sql.close();
  });

  test("insert, select, update, delete", async () => {
    await applyDdl(sql, "drizzle/parity/ddl/postgres.sql");

    const inserted = unwrap(
      ltins._lt_insert_build(
        ltins._lt_insert_returningAllColumns(
          ltins._lt_insert_valuesMany(
            ltdb._lt_db_insert(db, pgTable),
            list([
              list([ltsch._lt_schema_assign("name", ltexpr._lt_expr_str("ana")), ltsch._lt_schema_assign("age", ltexpr._lt_expr_int(30n))]),
              list([ltsch._lt_schema_assign("name", ltexpr._lt_expr_str("budi")), ltsch._lt_schema_assign("age", ltexpr._lt_expr_int(17n))]),
            ]),
          ),
        ),
      ),
    );
    const rows = (await sql.unsafe(inserted.sql, inserted.params)) as { name: string }[];
    expect(rows.map((row) => row.name)).toEqual(["ana", "budi"]);

    const selected = unwrap(
      ltsel._lt_select_build(
        ltsel._lt_select_orderBy(
          ltsel._lt_select_where(
            ltsel._lt_select_fields(
              ltsel._lt_select_from(ltdb._lt_db_select(db), pgTable),
              list([ltsch._lt_schema_field(pgTable, "name")]),
            ),
            ltexpr._lt_expr_gte(ltsch._lt_schema_col(pgTable, "age"), ltexpr._lt_expr_int(18n)),
          ),
          list([ltexpr._lt_expr_asc(ltsch._lt_schema_col(pgTable, "name"))]),
        ),
      ),
    );
    const found = (await sql.unsafe(selected.sql, selected.params)) as { name: string }[];
    expect(found.map((row) => row.name)).toEqual(["ana"]);

    const updated = unwrap(
      ltupd._lt_update_build(
        ltupd._lt_update_returningAllColumns(
          ltupd._lt_update_where(
            ltupd._lt_update_set(ltdb._lt_db_update(db, pgTable), list([ltsch._lt_schema_assign("age", ltexpr._lt_expr_int(18n))])),
            ltexpr._lt_expr_eq(ltsch._lt_schema_col(pgTable, "name"), ltexpr._lt_expr_str("budi")),
          ),
        ),
      ),
    );
    const updatedRows = (await sql.unsafe(updated.sql, updated.params)) as { age: number }[];
    expect(updatedRows.map((row) => row.age)).toEqual([18]);

    const deleted = unwrap(
      ltdel._lt_delete_build(
        ltdel._lt_delete_where(
          ltdb._lt_db_delete_(db, pgTable),
          ltexpr._lt_expr_eq(ltsch._lt_schema_col(pgTable, "name"), ltexpr._lt_expr_str("ana")),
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
  const db = ltdb._lt_db_create(mysqlDialect());

  afterAll(async () => {
    await sql.close();
  });

  test("insert, select, delete", async () => {
    await applyDdl(sql, "drizzle/parity/ddl/mysql.sql");

    const inserted = unwrap(insertRows(db, myTable, [["ana", 30]]));
    await sql.unsafe(inserted.sql, inserted.params);

    const selected = unwrap(
      ltsel._lt_select_build(
        ltsel._lt_select_where(
          ltsel._lt_select_fields(
            ltsel._lt_select_from(ltdb._lt_db_select(db), myTable),
            list([ltsch._lt_schema_field(myTable, "name")]),
          ),
          ltexpr._lt_expr_gt(ltsch._lt_schema_col(myTable, "age"), ltexpr._lt_expr_int(18n)),
        ),
      ),
    );
    const found = (await sql.unsafe(selected.sql, selected.params)) as { name: string }[];
    expect(found.map((row) => row.name)).toEqual(["ana"]);

    const deleted = unwrap(
      ltdel._lt_delete_build(
        ltdel._lt_delete_where(
          ltdb._lt_db_delete_(db, myTable),
          ltexpr._lt_expr_eq(ltsch._lt_schema_col(myTable, "name"), ltexpr._lt_expr_str("ana")),
        ),
      ),
    );
    await sql.unsafe(deleted.sql, deleted.params);
  });
});
