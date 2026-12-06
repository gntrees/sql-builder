import { LList } from "$rt";
import { _lt_db_create as create, _lt_db_select as dbSelect } from "$gen/db";
import { _lt_dialect_mysql as mysql, _lt_dialect_postgres as postgres, _lt_dialect_sqlite as sqlite } from "$gen/dialect";
import * as expr from "$gen/expr";
import { _lt_schema_table_posts_posts as posts } from "$gen/generated/schema_table_posts";
import { _lt_schema_table_users_users as users } from "$gen/generated/schema_table_users";
import { _lt_select_build as build, _lt_select_fields as fields, _lt_select_from as from, _lt_select_limit as limit, _lt_select_orderBy as orderBy, _lt_select_where as where } from "$gen/select";
import type { _lt_value_Value as Value } from "$gen/value";
import { columnMeta, inputFor, type DemoState } from "./state";

export type Query = { sql: string; params: unknown[] };

const DIALECTS = { postgres, mysql, sqlite } as const;

type ColumnLike = { asExpr: unknown };

function tableFor(state: DemoState) {
  return state.table === "users" ? users : posts;
}

function columnExpr(state: DemoState, name: string): ColumnLike {
  const table = tableFor(state) as unknown as Record<string, ColumnLike>;
  const column = table[name];
  if (!column) throw new Error(`unknown column ${state.table}.${name}`);
  return column;
}

function paramValue(value: Value): unknown {
  switch (value.tag) {
    case "Int":
      return Number(value.values[0]);
    case "Float":
    case "Str":
    case "Bool":
      return value.values[0];
    case "Null":
      return null;
    default:
      return value.values[0];
  }
}

function condition(state: DemoState): unknown {
  const filter = state.where;
  if (!filter) return null;
  const meta = columnMeta(state.table, filter.column);
  if (!meta) return null;

  const left = columnExpr(state, filter.column).asExpr as never;
  if (filter.op === "isNull") return expr._lt_expr_isNull(left);
  if (filter.op === "like") return expr._lt_expr_like(left, expr._lt_expr_str(filter.value) as never);

  const value = inputFor(meta, filter.value);
  const right = typeof value === "boolean" ? expr._lt_expr_bool(value) : typeof value === "number" ? expr._lt_expr_int(BigInt(value)) : expr._lt_expr_str(String(value));

  if (filter.op === "gt") return expr._lt_expr_gt(left, right as never);
  if (filter.op === "lt") return expr._lt_expr_lt(left, right as never);
  return expr._lt_expr_eq(left, right as never);
}

export function runOurs(state: DemoState): Query {
  const table = tableFor(state);
  let query = from(dbSelect(create(DIALECTS[state.dialect]())), table.tableInfo);

  const allColumns = Object.keys(table).filter((key) => (table as unknown as Record<string, ColumnLike>)[key]?.asExpr);
  if (state.columns.length > 0 && state.columns.length < allColumns.length) {
    const selected = state.columns.map((name) => columnExpr(state, name).asExpr as never);
    query = fields(query, new LList(selected));
  }

  const filter = condition(state);
  if (filter) query = where(query, filter as never);

  if (state.order) {
    const target = columnExpr(state, state.order.column).asExpr as never;
    query = orderBy(query, new LList([state.order.dir === "asc" ? expr._lt_expr_asc(target) : expr._lt_expr_desc(target)]));
  }

  if (state.limit && state.limit > 0) {
    query = limit(query, BigInt(state.limit));
  }

  const result = build(query);
  if (result.tag !== "ok") {
    throw new Error(`sql-builder could not render this query: ${result.values[0].tag}`);
  }

  const rendered = result.values[0];
  return { sql: rendered.sql, params: rendered.params.items.map(paramValue) };
}
