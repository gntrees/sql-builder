import { LList } from "$rt";
import { create, select as dbSelect } from "$gen/db";
import { mysql, postgres, sqlite } from "$gen/dialect";
import * as expr from "$gen/expr";
import { posts } from "$gen/generated/schema_table_posts";
import { users } from "$gen/generated/schema_table_users";
import { build, fields, from, limit, orderBy, where } from "$gen/select";
import type { Value } from "$gen/value";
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
  if (filter.op === "isNull") return expr.isNull(left);
  if (filter.op === "like") return expr.like(left, expr.str(filter.value) as never);

  const value = inputFor(meta, filter.value);
  const right = typeof value === "boolean" ? expr.bool(value) : typeof value === "number" ? expr.int(BigInt(value)) : expr.str(String(value));

  if (filter.op === "gt") return expr.gt(left, right as never);
  if (filter.op === "lt") return expr.lt_(left, right as never);
  return expr.eq(left, right as never);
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
    query = orderBy(query, new LList([state.order.dir === "asc" ? expr.asc(target) : expr.desc(target)]));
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
