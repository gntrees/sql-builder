import { afterAll, describe, expect, test } from "bun:test";
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { buildSchemaIR, type DmmfDocument } from "../dmmf.ts";
import { emitLt } from "../emit-lt.ts";

const repoRoot = join(import.meta.dir, "../..");
const ltBin =
    process.env.LT_BIN ??
    join(process.cwd(), "..", "gntrees-lingua-tungga", "target", "release", "lt");

const dmmf = JSON.parse(
    readFileSync(join(import.meta.dir, "fixtures/dmmf.json"), "utf8"),
) as DmmfDocument;
const { schema } = buildSchemaIR(dmmf, { prismaVersion: "7.10.1" });

const temp = mkdtempSync(join(tmpdir(), "lt-schema-runtime-"));
afterAll(() => rmSync(temp, { recursive: true, force: true }));

describe("generated schema runtime", () => {
    test.skipIf(!existsSync(ltBin))(`fluent port renders SQL (${ltBin})`, async () => {
        const generated = join(temp, "generated");
        mkdirSync(generated, { recursive: true });
        for (const file of emitLt(schema)) writeFileSync(join(generated, file.name), file.content);

        for (const file of [
            "core.lt",
            "sql_core.lt",
            "sql_tag.lt",
            "expr.lt",
            "schema.lt",
            "dialect.lt",
            "select.lt",
            "insert.lt",
            "update.lt",
            "delete.lt",
            "db.lt",
            "relations.lt",
        ]) {
            writeFileSync(
                join(temp, file),
                readFileSync(join(repoRoot, "lt-drizzle-v2/src", file), "utf8"),
            );
        }

        writeFileSync(
            join(temp, "use.lt"),
            `import db { create } "./db.lt"
import dialect { postgres } "./dialect.lt"
import expr { Expr } "./expr.lt"
import schema { Assignment } "./schema.lt"
import relations { on, on_alias } "./relations.lt"
import schema_enum_role { Role } "./generated/schema_enum_role.lt"
import schema_relations { users_organizations } "./generated/schema_relations.lt"
import schema_tables { all_table_meta } "./generated/schema_tables.lt"
import schema_table_users { users } "./generated/schema_table_users.lt"
import schema_table_audit { audit } "./generated/schema_table_audit.lt"
import select { Select } "./select.lt"

package use {
  export fn by_id() -> Expr {
    users.id.eq(1)
  }

  export fn distinct_from() -> Expr {
    users.id.is_distinct_from(1)
  }

  export fn table_count() -> Int {
    all_table_meta.len()
  }

  export fn relation() -> Expr {
    on(users_organizations)
  }

  export fn aliased_relation() -> Expr {
    on_alias(users_organizations, "u", "o")
  }

  export fn assignment() -> Assignment {
    users.display_name.assign(Some("bob"))
  }

  export fn admins() -> Expr {
    users.role.eq(Role.Admin)
  }

  export fn columns() -> List<Expr> {
    [users.id, users.display_name]
  }

  export fn audit_by_id() -> Expr {
    audit.id.eq(1)
  }

  export fn audit_alias() -> Select {
    let a = audit.alias("a")
    create(postgres()).select().fields([a.id]).from(a).where(a.id.eq(1))
  }

  export fn query() -> Select {
    create(postgres()).select().fields([users.id]).from(users).where(users.id.eq(1))
  }
}
`,
        );

        const buildProcess = Bun.spawnSync({
            cmd: [ltBin, "build", "-t", "ts", "use.lt", "--out", "out"],
            cwd: temp,
            stdout: "pipe",
            stderr: "pipe",
        });
        const buildError = new TextDecoder().decode(buildProcess.stderr);
        expect(buildError).toBe("");
        expect(buildProcess.exitCode).toBe(0);

        const root = join(temp, "out/ts");
        const { toSql } = await import(pathToFileURL(join(root, "src/expr.ts")).href);
        const { sqlToQuery, postgres } = await import(
            pathToFileURL(join(root, "src/dialect.ts")).href
        );
        const { build } = await import(pathToFileURL(join(root, "src/select.ts")).href);
        const { on, onAlias, onComposite } = await import(
            pathToFileURL(join(root, "src/relations.ts")).href
        );
        const { CompositeRelationMeta } = await import(
            pathToFileURL(join(root, "src/generated/schema_relations.ts")).href
        );
        const { LList } = await import(pathToFileURL(join(root, "_lingua_rt.ts")).href);
        const { byId, distinctFrom, tableCount, relation, aliasedRelation, assignment, admins, columns, auditById, auditAlias, query } =
            await import(pathToFileURL(join(root, "src/use.ts")).href);

        expect(tableCount()).toBeGreaterThan(0);

        const auditSql = sqlToQuery(postgres(), toSql(auditById()));
        expect(auditSql.sql).toBe('"auth"."audit"."id" = $1');

        const auditAliasResult = build(auditAlias());
        expect(auditAliasResult.tag).toBe("ok");
        expect(auditAliasResult.values[0].sql).toBe(
            'select "id" from "auth"."audit" "a" where "a"."id" = $1',
        );

        const byIdSql = sqlToQuery(postgres(), toSql(byId()));
        expect(byIdSql.sql).toBe('"users"."id" = $1');
        expect(byIdSql.params.items.map((item: any) => String(item.values[0]))).toEqual(["1"]);

        const distinctSql = sqlToQuery(postgres(), toSql(distinctFrom()));
        expect(distinctSql.sql).toBe('"users"."id" is distinct from $1');

        const adminSql = sqlToQuery(postgres(), toSql(admins()));
        expect(adminSql.sql).toBe('"users"."role" = $1');
        expect(adminSql.params.items.map((item: any) => String(item.values[0]))).toEqual(["admin"]);

        expect(columns().items).toHaveLength(2);

        const relationSql = sqlToQuery(postgres(), toSql(relation()));
        expect(relationSql.sql).toBe('"users"."orgId" = "organizations"."id"');
        expect(relationSql.params.items).toHaveLength(0);

        const aliasedSql = sqlToQuery(postgres(), toSql(aliasedRelation()));
        expect(aliasedSql.sql).toBe('"u"."orgId" = "o"."id"');

        const composite = new CompositeRelationMeta({
            name: "OrdersToUsers",
            fromTable: "orders",
            fromColumns: new LList(["user_id", "tenant_id"]),
            fromSchema: "public",
            toTable: "users",
            toColumns: new LList(["id", "tenant_id"]),
            toSchema: "public",
            onDelete: "NoAction",
            onUpdate: "NoAction",
        });
        const compositeSql = sqlToQuery(postgres(), toSql(onComposite(composite)));
        expect(compositeSql.sql).toBe(
            '("orders"."user_id" = "users"."id" and "orders"."tenant_id" = "users"."tenant_id")',
        );

        expect(assignment().column).toBe("displayName");
        const assignmentSql = sqlToQuery(postgres(), toSql(assignment().value));
        expect(assignmentSql.sql).toBe("$1");
        expect(assignmentSql.params.items.map((item: any) => String(item.values[0]))).toEqual([
            "bob",
        ]);

        const result = build(query());
        expect(result.tag).toBe("ok");
        const rendered = result.values[0];
        expect(rendered.sql).toBe('select "id" from "users" where "users"."id" = $1');
        expect(rendered.params.items.map((item: any) => String(item.values[0]))).toEqual(["1"]);
    });
});
