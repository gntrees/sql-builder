import { asc, desc, eq, gt, isNull, like, lt } from "drizzle-orm";
import { boolean as mysqlBoolean, int as mysqlInt, mysqlEnum, mysqlTable, varchar as mysqlVarchar } from "drizzle-orm/mysql-core";
import { drizzle as mysqlDrizzle } from "drizzle-orm/mysql-proxy";
import { boolean, integer, pgEnum, pgTable, serial, text, varchar } from "drizzle-orm/pg-core";
import { drizzle as pgDrizzle } from "drizzle-orm/pg-proxy";
import { integer as sqliteInt, sqliteTable, text as sqliteText } from "drizzle-orm/sqlite-core";
import { drizzle as sqliteDrizzle } from "drizzle-orm/sqlite-proxy";
import { TABLES, columnMeta, inputFor, type DemoState } from "./state";
import type { Query } from "./ours";

const stub = async () => ({ rows: [] });

const roleEnum = pgEnum("user_role", ["user", "admin"]);

const pgUsers = pgTable("users", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  active: boolean("active").notNull().default(false),
  age: integer("age"),
  email: varchar("email", { length: 255 }).unique(),
  role: roleEnum("role").notNull().default("user"),
});

const pgPosts = pgTable("posts", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  title: text("title").notNull(),
});

const myUsers = mysqlTable("users", {
  id: mysqlInt("id").autoincrement(),
  name: mysqlVarchar("name", { length: 255 }).notNull(),
  active: mysqlBoolean("active").notNull().default(false),
  age: mysqlInt("age"),
  email: mysqlVarchar("email", { length: 255 }).unique(),
  role: mysqlEnum("role", ["user", "admin"]).notNull().default("user"),
});

const myPosts = mysqlTable("posts", {
  id: mysqlInt("id").autoincrement(),
  userId: mysqlInt("user_id").notNull(),
  title: mysqlVarchar("title", { length: 255 }).notNull(),
});

const sqUsers = sqliteTable("users", {
  id: sqliteInt("id").primaryKey(),
  name: sqliteText("name").notNull(),
  active: sqliteInt("active").notNull().default(0),
  age: sqliteInt("age"),
  email: sqliteText("email").unique(),
  role: sqliteText("role", { enum: ["user", "admin"] }).notNull().default("user"),
});

const sqPosts = sqliteTable("posts", {
  id: sqliteInt("id").primaryKey(),
  userId: sqliteInt("user_id").notNull(),
  title: sqliteText("title").notNull(),
});

const MIRRORS = {
  postgres: { db: pgDrizzle(stub), tables: { users: pgUsers, posts: pgPosts } },
  mysql: { db: mysqlDrizzle(stub), tables: { users: myUsers, posts: myPosts } },
  sqlite: { db: sqliteDrizzle(stub), tables: { users: sqUsers, posts: sqPosts } },
} as const;

export function runTheirs(state: DemoState): Query {
  const mirror = MIRRORS[state.dialect];
  const table = mirror.tables[state.table] as unknown as Record<string, unknown>;
  const db = mirror.db as unknown as { select: (selection?: Record<string, unknown>) => any };

  const allColumns = TABLES[state.table].columns.map((column) => column.name);
  const subset =
    state.columns.length > 0 && state.columns.length < allColumns.length
      ? Object.fromEntries(state.columns.map((name) => [name, table[name]]))
      : undefined;

  let query = subset ? db.select(subset) : db.select();
  query = query.from(mirror.tables[state.table]);

  const filter = state.where;
  if (filter) {
    const meta = columnMeta(state.table, filter.column);
    const column = table[filter.column];
    if (meta && column) {
      if (filter.op === "isNull") {
        query = query.where(isNull(column as never));
      } else {
        const value = inputFor(meta, filter.value);
        const condition =
          filter.op === "gt"
            ? gt(column as never, value as never)
            : filter.op === "lt"
              ? lt(column as never, value as never)
              : filter.op === "like"
                ? like(column as never, String(value) as never)
                : eq(column as never, value as never);
        query = query.where(condition);
      }
    }
  }

  if (state.order) {
    const column = table[state.order.column];
    if (column) {
      query = query.orderBy(state.order.dir === "asc" ? asc(column as never) : desc(column as never));
    }
  }

  if (state.limit && state.limit > 0) {
    query = query.limit(state.limit);
  }

  const rendered = query.toSQL() as { sql: string; params: unknown[] };
  return { sql: rendered.sql, params: [...rendered.params] };
}
