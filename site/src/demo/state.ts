export type Dialect = "postgres" | "mysql" | "sqlite";
export type TableName = "users" | "posts";
export type Op = "eq" | "gt" | "lt" | "like" | "isNull";
export type ColumnKind = "int" | "str" | "bool" | "nullable-int" | "nullable-str" | "enum";
export type InputKind = "number" | "text" | "boolean" | "none";

export type ColumnMeta = {
  name: string;
  label: string;
  kind: ColumnKind;
  input: InputKind;
  ops: Op[];
};

export type TableMeta = {
  label: string;
  columns: ColumnMeta[];
};

export type DemoState = {
  table: TableName;
  dialect: Dialect;
  columns: string[];
  where: { column: string; op: Op; value: string } | null;
  order: { column: string; dir: "asc" | "desc" } | null;
  limit: number | null;
};

const INT_OPS: Op[] = ["eq", "gt", "lt"];
const STR_OPS: Op[] = ["eq", "like"];

export const TABLES: Record<TableName, TableMeta> = {
  users: {
    label: "users",
    columns: [
      { name: "id", label: "id", kind: "int", input: "number", ops: INT_OPS },
      { name: "name", label: "name", kind: "str", input: "text", ops: STR_OPS },
      { name: "active", label: "active", kind: "bool", input: "boolean", ops: ["eq"] },
      { name: "age", label: "age", kind: "nullable-int", input: "number", ops: [...INT_OPS, "isNull"] },
      { name: "email", label: "email", kind: "nullable-str", input: "text", ops: [...STR_OPS, "isNull"] },
      { name: "role", label: "role", kind: "enum", input: "text", ops: ["eq"] },
    ],
  },
  posts: {
    label: "posts",
    columns: [
      { name: "id", label: "id", kind: "int", input: "number", ops: INT_OPS },
      { name: "userId", label: "user_id", kind: "int", input: "number", ops: INT_OPS },
      { name: "title", label: "title", kind: "str", input: "text", ops: STR_OPS },
    ],
  },
};

export function columnMeta(table: TableName, name: string): ColumnMeta | undefined {
  return TABLES[table].columns.find((column) => column.name === name);
}

export function defaultState(table: TableName = "users"): DemoState {
  return {
    table,
    dialect: "postgres",
    columns: TABLES[table].columns.map((column) => column.name),
    where: { column: "id", op: "eq", value: "1" },
    order: null,
    limit: null,
  };
}

export const DEFAULT_STATE = defaultState();

export function nextState(state: DemoState, patch: Partial<DemoState>): DemoState {
  const next = { ...state, ...patch };

  if (patch.table && patch.table !== state.table) {
    return { ...defaultState(patch.table), dialect: patch.dialect ?? state.dialect };
  }

  if (patch.columns) {
    const allowed = TABLES[next.table].columns.map((column) => column.name);
    next.columns = allowed.filter((name) => patch.columns?.includes(name));
    if (next.columns.length === 0) next.columns = allowed;
  }

  if (next.where) {
    const meta = columnMeta(next.table, next.where.column);
    if (!meta) {
      next.where = { column: "id", op: "eq", value: "1" };
    } else if (patch.where?.column && patch.where.column !== state.where?.column) {
      next.where = { column: meta.name, op: meta.ops[0] ?? "eq", value: defaultInputValue(meta) };
    } else if (!meta.ops.includes(next.where.op)) {
      next.where = { ...next.where, op: meta.ops[0] ?? "eq" };
    }
  }

  if (next.order && !TABLES[next.table].columns.some((column) => column.name === next.order?.column)) {
    next.order = null;
  }

  return next;
}

export function defaultInputValue(meta: ColumnMeta): string {
  if (meta.input === "boolean") return "true";
  if (meta.input === "number") return "1";
  if (meta.input === "none") return "";
  return "";
}

export function inputFor(meta: ColumnMeta, value: string): unknown {
  switch (meta.kind) {
    case "int":
    case "nullable-int": {
      const parsed = Number.parseInt(value, 10);
      return Number.isFinite(parsed) ? parsed : 0;
    }
    case "bool":
      return value === "true";
    default:
      return value;
  }
}
