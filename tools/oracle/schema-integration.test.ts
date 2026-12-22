// The generated schema packages against the application database itself.
//
// Unlike the differential gate (hand-built tables) and schema/test (string
// assertions), this test proves that the committed schema IR is usable: table
// metadata, typed accessors, relation bindings, and assignments all come from
// `schema/schema.json`, and the rendered SQL runs against the tables created by
// `db/migrations/{postgres,mysql}`.
//
// Run through drizzle/verify-db.sh, or manually with DB_TESTS=1 after
// applying the application migrations.
import { flushRecords, recordSql } from "./db-record";
import { mysqlDriver, postgresDriver, type Driver } from "./drivers";
import { after as afterAll, before as beforeAll, describe, expect, test } from "./harness";

import { Some } from "../../generated/drizzle/typescript/_lingua_rt";
import * as ltdb from "../../generated/drizzle/typescript/src/db";
import * as ltdel from "../../generated/drizzle/typescript/src/delete";
import { _lt_dialect_mysql as mysqlDialect, _lt_dialect_postgres as postgresDialect } from "../../generated/drizzle/typescript/src/dialect";
import * as ltexpr from "../../generated/drizzle/typescript/src/expr";
import { _lt_schema_bool_assign as assignBool, _lt_schema_bool_eq as eqBool } from "../../generated/drizzle/typescript/src/generated/schema_bool";
import { _lt_schema_enum_user_role_assign as assignRole, _lt_schema_enum_user_role_eq as eqRole, _lt_schema_enum_user_role_UserRole as UserRole } from "../../generated/drizzle/typescript/src/generated/schema_enum_user_role";
import { _lt_schema_int_asc as asc, _lt_schema_int_assign as assignInt } from "../../generated/drizzle/typescript/src/generated/schema_int";
import { _lt_schema_nullable_int_assign as assignNullableInt, _lt_schema_nullable_int_assignNull as assignNullInt, _lt_schema_nullable_int_desc as descNullableInt, _lt_schema_nullable_int_gte as gteNullableInt } from "../../generated/drizzle/typescript/src/generated/schema_nullable_int";
import { _lt_schema_nullable_str_assign as assignNullableStr, _lt_schema_nullable_str_isNull as isNullNullableStr } from "../../generated/drizzle/typescript/src/generated/schema_nullable_str";
import { _lt_schema_relations_POSTS_USERS as postsUsers } from "../../generated/drizzle/typescript/src/generated/schema_relations";
import { _lt_schema_str_assign as assignStr, _lt_schema_str_eq as eqStr } from "../../generated/drizzle/typescript/src/generated/schema_str";
import { _lt_schema_table_posts_alias as aliasPosts, _lt_schema_table_posts_POSTS as posts } from "../../generated/drizzle/typescript/src/generated/schema_table_posts";
import { _lt_schema_table_users_alias as aliasUsers, _lt_schema_table_users_USERS as users } from "../../generated/drizzle/typescript/src/generated/schema_table_users";
import * as ltins from "../../generated/drizzle/typescript/src/insert";
import * as ltsch from "../../generated/drizzle/typescript/src/schema";
import * as ltsel from "../../generated/drizzle/typescript/src/select";
import * as ltupd from "../../generated/drizzle/typescript/src/update";

afterAll(flushRecords);

const enabled = process.env.DB_TESTS === "1";
const describeDb = enabled ? describe : describe.skip;

const dialects = ["postgres", "mysql"] as const;
type DialectName = (typeof dialects)[number];

const urls: Record<DialectName, string> = {
  postgres:
    process.env.LT_DRIZZLE_PG_URL ?? "postgres://gntrees:gntrees@127.0.0.1:5433/gntrees_test",
  mysql:
    process.env.LT_DRIZZLE_MYSQL_URL ?? "mysql://gntrees:gntrees@127.0.0.1:3307/gntrees_test",
};

function list<T>(items: readonly T[]): readonly T[] {
  return items;
}

function dialect(name: DialectName) {
  return name === "postgres" ? postgresDialect() : mysqlDialect();
}

function dbFor(name: DialectName): ltdb._lt_db_Db {
  return ltdb._lt_db_create(dialect(name));
}

function native(value: any): unknown {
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
      throw new Error(`unsupported value tag ${value.tag}`);
  }
}

type Query = { sql: string; params: unknown[] };

function unwrap(result: any): Query {
  if (result.tag === "err") {
    throw new Error(`build failed: ${result.values[0]?.tag}`);
  }
  const rendered = result.values[0];
  return { sql: rendered.sql, params: rendered.params.map(native) };
}

function execute(sql: Driver, query: Query): Promise<unknown[]> {
  return query.params.length > 0
    ? (sql.unsafe(query.sql, query.params) as Promise<unknown[]>)
    : (sql.unsafe(query.sql) as Promise<unknown[]>);
}

const selectQuery = (query: ltsel._lt_select_Select) => unwrap(ltsel._lt_select_build(query));
const insertQuery = (query: ltins._lt_insert_Insert) => unwrap(ltins._lt_insert_build(query));
const updateQuery = (query: ltupd._lt_update_Update) => unwrap(ltupd._lt_update_build(query));
const deleteQuery = (query: ltdel._lt_delete_Delete) => unwrap(ltdel._lt_delete_build(query));

function base(name: DialectName, table: ltsch._lt_schema_Table): ltsel._lt_select_Select {
  return ltsel._lt_select_from(ltdb._lt_db_select(dbFor(name)), table);
}

function selected(table: ltsch._lt_schema_Table, names: string[]): readonly ltexpr._lt_expr_Expr[] {
  return list(names.map((name) => ltsch._lt_schema_field(table, name)));
}

function userRow(...assignments: ltsch._lt_schema_Assignment[]): readonly ltsch._lt_schema_Assignment[] {
  return list(assignments);
}

function relationOn(
  fromTable: ltsch._lt_schema_Table,
  toTable: ltsch._lt_schema_Table,
  relation: typeof postsUsers,
): ltexpr._lt_expr_Expr {
  return ltexpr._lt_expr_eq(
    ltsch._lt_schema_col(fromTable, relation.fromColumn),
    ltsch._lt_schema_col(toTable, relation.toColumn),
  );
}

for (const name of dialects) {
  describeDb(`${name}: generated schema against the application database`, () => {
    const sql = recordSql(
      name === "postgres" ? postgresDriver(urls[name]) : mysqlDriver(urls[name]),
    );

    async function reset(): Promise<void> {
      if (name === "postgres") {
        await sql.unsafe("TRUNCATE users RESTART IDENTITY CASCADE");
      } else {
        await sql.unsafe("SET FOREIGN_KEY_CHECKS = 0");
        try {
          await sql.unsafe("TRUNCATE TABLE posts");
          await sql.unsafe("TRUNCATE TABLE users");
        } finally {
          await sql.unsafe("SET FOREIGN_KEY_CHECKS = 1");
        }
      }
    }

    beforeAll(async () => {
      await reset();

      // alice sets every column explicitly; bob omits role and email so the
      // database defaults (role 'user') and NULL are exercised by the insert.
      await execute(
        sql,
        insertQuery(
          ltins._lt_insert_valuesMany(
            ltdb._lt_db_insert(dbFor(name), users.tableInfo),
            list([
              userRow(
                assignStr(users.name, "alice"),
                assignBool(users.active, true),
                assignNullableInt(users.age, Some(30n)),
                assignNullableStr(users.email, Some("alice@example.com")),
                assignRole(users.role, UserRole.Admin),
              ),
              userRow(
                assignStr(users.name, "bob"),
                assignBool(users.active, false),
                assignNullableInt(users.age, Some(17n)),
              ),
            ]),
          ),
        ),
      );

      await execute(
        sql,
        insertQuery(
          ltins._lt_insert_valuesMany(
            ltdb._lt_db_insert(dbFor(name), posts.tableInfo),
            list([
              list([
                assignInt(posts.userId, 1n),
                assignStr(posts.title, "hello"),
              ]),
              list([
                assignInt(posts.userId, 2n),
                assignStr(posts.title, "world"),
              ]),
            ]),
          ),
        ),
      );
    });

    afterAll(async () => {
      await reset();
      await sql.close();
    });

    test("table metadata comes from the generated schema", () => {
      expect(users.tableInfo.name).toBe("users");
      expect(users.tableInfo.columns.map((column) => column.name)).toEqual([
        "id",
        "name",
        "active",
        "age",
        "email",
        "role",
      ]);
      expect(posts.tableInfo.name).toBe("posts");
    });

    test("typed accessor renders a parameterised predicate", async () => {
      const query = selectQuery(
        ltsel._lt_select_where(
          ltsel._lt_select_fields(base(name, users.tableInfo), selected(users.tableInfo, ["id", "name"])),
          eqStr(users.name, "alice"),
        ),
      );

      if (name === "postgres") {
        expect(query.sql).toBe('select "id", "name" from "users" where "users"."name" = $1');
        expect(query.params).toEqual(["alice"]);
      } else {
        expect(query.sql).toBe("select `id`, `name` from `users` where `users`.`name` = ?");
        expect(query.params).toEqual(["alice"]);
      }

      const rows = (await execute(sql, query)) as any[];
      expect(rows).toHaveLength(1);
      expect(rows[0].name).toBe("alice");
    });

    test("enum accessor binds the database value", async () => {
      const query = selectQuery(
        ltsel._lt_select_where(
          ltsel._lt_select_fields(base(name, users.tableInfo), selected(users.tableInfo, ["name"])),
          eqRole(users.role, UserRole.Admin),
        ),
      );

      expect(query.params).toEqual(["admin"]);
      const rows = (await execute(sql, query)) as any[];
      expect(rows.map((row) => row.name)).toEqual(["alice"]);
    });

    test("omitted insert columns fall back to default and NULL", async () => {
      const rows = (await execute(
        sql,
        selectQuery(
          ltsel._lt_select_where(
            ltsel._lt_select_fields(base(name, users.tableInfo), selected(users.tableInfo, ["name", "email", "role"])),
            eqStr(users.name, "bob"),
          ),
        ),
      )) as any[];

      expect(rows).toHaveLength(1);
      expect(rows[0].email).toBe(null);
      expect(rows[0].role).toBe("user");
    });

    test("nullable column accessor", async () => {
      const query = selectQuery(
        ltsel._lt_select_where(
          ltsel._lt_select_fields(base(name, users.tableInfo), selected(users.tableInfo, ["name"])),
          isNullNullableStr(users.email),
        ),
      );

      const rows = (await execute(sql, query)) as any[];
      expect(rows.map((row) => row.name)).toEqual(["bob"]);
    });

    test("join uses the generated relation binding", async () => {
      const query = selectQuery(
        ltsel._lt_select_orderBy(
          ltsel._lt_select_innerJoin(
            ltsel._lt_select_fields(
              base(name, users.tableInfo),
              list([ltsch._lt_schema_field(users.tableInfo, "name"), ltsch._lt_schema_field(posts.tableInfo, "title")]),
            ),
            posts.tableInfo,
            relationOn(posts.tableInfo, users.tableInfo, postsUsers),
          ),
          list([asc(users.id)]),
        ),
      );

      if (name === "postgres") {
        expect(query.sql).toBe(
          'select "users"."name", "posts"."title" from "users" inner join "posts" on "posts"."user_id" = "users"."id" order by "users"."id" asc',
        );
      }

      const rows = (await execute(sql, query)) as any[];
      expect(rows.map((row) => row.title)).toEqual(["hello", "world"]);
    });

    test("join uses relation binding for aliased tables", async () => {
      const aliasedUsers = aliasUsers(users, "u");
      const aliasedPosts = aliasPosts(posts, "p");
      const query = selectQuery(
        ltsel._lt_select_orderBy(
          ltsel._lt_select_innerJoin(
            ltsel._lt_select_fields(
              base(name, aliasedUsers.tableInfo),
              list([
                ltsch._lt_schema_field(aliasedUsers.tableInfo, "name"),
                ltsch._lt_schema_field(aliasedPosts.tableInfo, "title"),
              ]),
            ),
            aliasedPosts.tableInfo,
            relationOn(aliasedPosts.tableInfo, aliasedUsers.tableInfo, postsUsers),
          ),
          list([ltexpr._lt_expr_asc(ltsch._lt_schema_field(aliasedPosts.tableInfo, "title"))]),
        ),
      );

      if (name === "postgres") {
        expect(query.sql).toBe(
          'select "u"."name", "p"."title" from "users" "u" inner join "posts" "p" on "p"."user_id" = "u"."id" order by "p"."title" asc',
        );
      }

      const rows = (await execute(sql, query)) as any[];
      expect(rows.map((row) => row.title)).toEqual(["hello", "world"]);
    });

    test("filter, order and limit select active adults", async () => {
      const query = selectQuery(
        ltsel._lt_select_limit(
          ltsel._lt_select_orderBy(
            ltsel._lt_select_where(
              ltsel._lt_select_fields(
                base(name, users.tableInfo),
                selected(users.tableInfo, ["name", "age"]),
              ),
              ltexpr._lt_expr_and([
                eqBool(users.active, true),
                gteNullableInt(users.age, 18n),
              ]),
            ),
            list([descNullableInt(users.age)]),
          ),
          1n,
        ),
      );

      if (name === "postgres") {
        expect(query.sql).toBe(
          'select "name", "age" from "users" where ("users"."active" = $1 and "users"."age" >= $2) order by "users"."age" desc limit $3',
        );
      } else {
        expect(query.sql).toBe(
          "select `name`, `age` from `users` where (`users`.`active` = ? and `users`.`age` >= ?) order by `users`.`age` desc limit ?",
        );
      }
      expect(query.params).toEqual([true, 18, 1]);

      const rows = (await execute(sql, query)) as { name: string; age: number }[];
      expect(rows.map((row) => row.name)).toEqual(["alice"]);
      expect(Number(rows[0].age)).toBe(30);
    });

    test("aggregate with an alias counts active users", async () => {
      const query = selectQuery(
        ltsel._lt_select_where(
          ltsel._lt_select_fields(
            base(name, users.tableInfo),
            list([
              ltexpr._lt_expr_asAlias(
                ltexpr._lt_expr_count(ltsch._lt_schema_col(users.tableInfo, "id")),
                "total",
              ),
            ]),
          ),
          eqBool(users.active, true),
        ),
      );

      if (name === "postgres") {
        expect(query.sql).toBe(
          'select count("id") as "total" from "users" where "users"."active" = $1',
        );
      } else {
        expect(query.sql).toBe(
          "select count(`id`) as `total` from `users` where `users`.`active` = ?",
        );
      }
      expect(query.params).toEqual([true]);

      const rows = (await execute(sql, query)) as { total: number | string }[];
      expect(rows).toHaveLength(1);
      expect(Number(rows[0].total)).toBe(1);
    });

    test("subquery filters users by a related post", async () => {
      const relatedPosts = ltsel._lt_select_where(
        ltsel._lt_select_fields(
          base(name, posts.tableInfo),
          list([ltsch._lt_schema_col(posts.tableInfo, "user_id")]),
        ),
        eqStr(posts.title, "hello"),
      );
      const query = selectQuery(
        ltsel._lt_select_where(
          ltsel._lt_select_fields(
            base(name, users.tableInfo),
            selected(users.tableInfo, ["name"]),
          ),
          ltsel._lt_select_inSubquery(
            ltsch._lt_schema_col(users.tableInfo, "id"),
            relatedPosts,
          ),
        ),
      );

      if (name === "postgres") {
        expect(query.sql).toBe(
          'select "name" from "users" where "users"."id" in (select "user_id" from "posts" where "posts"."title" = $1)',
        );
      } else {
        expect(query.sql).toBe(
          "select `name` from `users` where `users`.`id` in (select `user_id` from `posts` where `posts`.`title` = ?)",
        );
      }
      expect(query.params).toEqual(["hello"]);

      const rows = (await execute(sql, query)) as { name: string }[];
      expect(rows.map((row) => row.name)).toEqual(["alice"]);
    });

    test("group_by and having aggregate active statuses", async () => {
      const query = selectQuery(
        ltsel._lt_select_orderBy(
          ltsel._lt_select_having(
            ltsel._lt_select_groupBy(
              ltsel._lt_select_fields(
                base(name, users.tableInfo),
                list([
                  ltsch._lt_schema_col(users.tableInfo, "active"),
                  ltexpr._lt_expr_asAlias(
                    ltexpr._lt_expr_count(ltsch._lt_schema_col(users.tableInfo, "id")),
                    "total",
                  ),
                ]),
              ),
              list([ltsch._lt_schema_col(users.tableInfo, "active")]),
            ),
            ltexpr._lt_expr_gte(
              ltexpr._lt_expr_count(ltsch._lt_schema_col(users.tableInfo, "id")),
              ltexpr._lt_expr_int(1n),
            ),
          ),
          list([ltexpr._lt_expr_asc(ltsch._lt_schema_col(users.tableInfo, "active"))]),
        ),
      );

      if (name === "postgres") {
        expect(query.sql).toBe(
          'select "active", count("id") as "total" from "users" group by "users"."active" having count("users"."id") >= $1 order by "users"."active" asc',
        );
      } else {
        expect(query.sql).toBe(
          "select `active`, count(`id`) as `total` from `users` group by `users`.`active` having count(`users`.`id`) >= ? order by `users`.`active` asc",
        );
      }
      expect(query.params).toEqual([1]);

      const rows = (await execute(sql, query)) as { total: number | string }[];
      expect(rows).toHaveLength(2);
      expect(rows.map((row) => Number(row.total))).toEqual([1, 1]);
    });

    test("CTE filters active users", async () => {
      const activeUsers = ltsel._lt_select_where(
        ltsel._lt_select_fields(
          base(name, users.tableInfo),
          selected(users.tableInfo, ["id", "name"]),
        ),
        eqBool(users.active, true),
      );
      const named = ltsel._lt_select_withCte(
        ltdb._lt_db_select(dbFor(name)),
        "active_users",
        activeUsers,
      );
      const cteTable = ltsch._lt_schema_plain("active_users", users.tableInfo.columns);
      const query = selectQuery(
        ltsel._lt_select_fields(
          ltsel._lt_select_from(named, cteTable),
          selected(cteTable, ["name"]),
        ),
      );

      if (name === "postgres") {
        expect(query.sql).toBe(
          'with "active_users" as (select "id", "name" from "users" where "users"."active" = $1) select "name" from "active_users"',
        );
      } else {
        expect(query.sql).toBe(
          "with `active_users` as (select `id`, `name` from `users` where `users`.`active` = ?) select `name` from `active_users`",
        );
      }
      expect(query.params).toEqual([true]);

      const rows = (await execute(sql, query)) as { name: string }[];
      expect(rows.map((row) => row.name)).toEqual(["alice"]);
    });

    test("set operations union, intersect, and except", async () => {
      const userAges = () =>
        ltsel._lt_select_fields(
          base(name, users.tableInfo),
          list([ltsch._lt_schema_col(users.tableInfo, "age")]),
        );
      const postIds = () =>
        ltsel._lt_select_fields(
          base(name, posts.tableInfo),
          list([ltsch._lt_schema_col(posts.tableInfo, "id")]),
        );

      const unionQuery = selectQuery(ltsel._lt_select_union(userAges(), postIds()));
      const intersectQuery = selectQuery(
        ltsel._lt_select_intersect(userAges(), postIds()),
      );
      const exceptQuery = selectQuery(
        ltsel._lt_select_exceptQuery(userAges(), postIds()),
      );

      if (name === "postgres") {
        expect(unionQuery.sql).toBe(
          '(select "age" from "users") union (select "id" from "posts")',
        );
        expect(intersectQuery.sql).toBe(
          '(select "age" from "users") intersect (select "id" from "posts")',
        );
        expect(exceptQuery.sql).toBe(
          '(select "age" from "users") except (select "id" from "posts")',
        );
      } else {
        expect(unionQuery.sql).toBe(
          "(select `age` from `users`) union (select `id` from `posts`)",
        );
        expect(intersectQuery.sql).toBe(
          "(select `age` from `users`) intersect (select `id` from `posts`)",
        );
        expect(exceptQuery.sql).toBe(
          "(select `age` from `users`) except (select `id` from `posts`)",
        );
      }

      const valuesOf = async (query: Query) => {
        const rows = (await execute(sql, query)) as { age: number | string }[];
        return rows.map((row) => Number(row.age)).sort((left, right) => left - right);
      };
      expect(await valuesOf(unionQuery)).toEqual([1, 2, 17, 30]);
      expect(await valuesOf(intersectQuery)).toEqual([]);
      expect(await valuesOf(exceptQuery)).toEqual([17, 30]);
    });

    test("insert, update and delete use generated assignments", async () => {
      await execute(
        sql,
        insertQuery(
          ltins._lt_insert_values(
            ltdb._lt_db_insert(dbFor(name), users.tableInfo),
            userRow(
              assignStr(users.name, "carol"),
              assignBool(users.active, true),
            ),
          ),
        ),
      );

      const created = (await execute(
        sql,
        selectQuery(
          ltsel._lt_select_where(
            ltsel._lt_select_fields(base(name, users.tableInfo), selected(users.tableInfo, ["id", "role"])),
            eqStr(users.name, "carol"),
          ),
        ),
      )) as any[];
      expect(created).toHaveLength(1);
      expect(created[0].role).toBe("user");

      await execute(
        sql,
        updateQuery(
          ltupd._lt_update_where(
            ltupd._lt_update_set(
              ltdb._lt_db_update(dbFor(name), users.tableInfo),
              list([
                assignNullableInt(users.age, Some(28n)),
                assignRole(users.role, UserRole.Admin),
              ]),
            ),
            eqStr(users.name, "carol"),
          ),
        ),
      );

      const updated = (await execute(
        sql,
        selectQuery(
          ltsel._lt_select_where(
            ltsel._lt_select_fields(base(name, users.tableInfo), selected(users.tableInfo, ["age", "role"])),
            eqStr(users.name, "carol"),
          ),
        ),
      )) as any[];
      expect(Number(updated[0].age)).toBe(28);
      expect(updated[0].role).toBe("admin");

      await execute(
        sql,
        deleteQuery(
          ltdel._lt_delete_where(
            ltdb._lt_db_delete$(dbFor(name), users.tableInfo),
            eqStr(users.name, "carol"),
          ),
        ),
      );

      const remaining = (await execute(
        sql,
        selectQuery(
          ltsel._lt_select_where(
            ltsel._lt_select_fields(base(name, users.tableInfo), selected(users.tableInfo, ["name"])),
            eqStr(users.name, "carol"),
          ),
        ),
      )) as any[];
      expect(remaining).toHaveLength(0);
    });

    test("assign_null writes SQL NULL", async () => {
      const query = updateQuery(
        ltupd._lt_update_where(
          ltupd._lt_update_set(
            ltdb._lt_db_update(dbFor(name), users.tableInfo),
            list([assignNullInt(users.age)]),
          ),
          eqStr(users.name, "bob"),
        ),
      );

      await execute(sql, query);
      const rows = (await execute(
        sql,
        selectQuery(
          ltsel._lt_select_where(
            ltsel._lt_select_fields(base(name, users.tableInfo), selected(users.tableInfo, ["age"])),
            eqStr(users.name, "bob"),
          ),
        ),
      )) as any[];
      expect(rows[0].age).toBe(null);
    });
  });
}
