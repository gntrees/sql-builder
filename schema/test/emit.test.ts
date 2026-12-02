import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { buildSchemaIR, type DmmfDocument, type DmmfField } from "../dmmf.ts";
import { emitLt } from "../emit-lt.ts";
import { readFileSync } from "node:fs";

function scalarField(name: string, options: Partial<DmmfField> = {}): DmmfField {
    return {
        name,
        kind: "scalar",
        type: "Int",
        isList: false,
        isRequired: true,
        isUnique: false,
        isId: false,
        hasDefaultValue: false,
        ...options,
    };
}

function objectField(
    name: string,
    type: string,
    from: string[],
    to: string[],
): DmmfField {
    return {
        name,
        kind: "object",
        type,
        isList: false,
        isRequired: false,
        isUnique: false,
        isId: false,
        hasDefaultValue: false,
        relationFromFields: from,
        relationToFields: to,
    };
}

function enumField(name: string, type: string, options: Partial<DmmfField> = {}): DmmfField {
    return {
        name,
        kind: "enum",
        type,
        isList: false,
        isRequired: true,
        isUnique: false,
        isId: false,
        hasDefaultValue: false,
        ...options,
    };
}

const fixture = JSON.parse(
    readFileSync(join(import.meta.dir, "fixtures/dmmf.json"), "utf8"),
) as DmmfDocument;
const { schema } = buildSchemaIR(fixture, { prismaVersion: "7.10.1" });
const files = emitLt(schema);
const byName = new Map(files.map((file) => [file.name, file.content]));

const ltBin =
    process.env.LT_BIN ??
    join(process.cwd(), "..", "gntrees-lingua-tungga", "target", "release", "lt");

const repoRoot = join(import.meta.dir, "../..");
const temp = mkdtempSync(join(tmpdir(), "lt-schema-"));
afterAll(() => rmSync(temp, { recursive: true, force: true }));

describe("schema IR -> LT", () => {
    test("emits the expr, scalar, enum, unsupported, and table packages", () => {
        expect([...byName.keys()].sort()).toEqual([
            "schema_all.lt",
            "schema_bool.lt",
            "schema_decimal.lt",
            "schema_enum_role.lt",
            "schema_float.lt",
            "schema_int.lt",
            "schema_meta.lt",
            "schema_nullable_str.lt",
            "schema_nullable_uuid.lt",
            "schema_relations.lt",
            "schema_str.lt",
            "schema_table_audit.lt",
            "schema_table_organizations.lt",
            "schema_table_users.lt",
            "schema_tables.lt",
            "schema_temporal.lt",
            "schema_unsupported.lt",
            "schema_uuid.lt",
        ]);
    });

    test("keeps SQL names separate from accessor names", () => {
        const users = byName.get("schema_table_users.lt")!;
        expect(users).toContain("embed table_info: Table");
        expect(users).toContain("display_name: NullableStrColumn");
        expect(users).toContain('column: "displayName"');
        expect(users).toContain('column: "createdAt"');
        expect(users).toContain('column: "orgId"');
        expect(users).toContain("metadata: UnsupportedColumn");
        expect(users).toContain('sql_type: "JsonB"');

        const audit = byName.get("schema_table_audit.lt")!;
        expect(audit).toContain('schema: Some("auth")');

        const meta = byName.get("schema_tables.lt")!;
        expect(meta).toContain("export let users_meta: TableMeta");
        expect(meta).toContain('primary_key: ["id"]');
        expect(meta).toContain('default_sql: "autoincrement"');
        expect(meta).toContain(`default_sql: "'USER'"`);
        expect(meta).toContain("export let all_table_meta: List<TableMeta>");
        expect(meta).toContain("export let audit_meta: TableMeta");
    });

    test("emits typed operators and enum value mapping", () => {
        expect(byName.get("schema_int.lt")).toContain(
            "export fn gt(c: IntColumn, v: Int) -> Expr",
        );
        expect(byName.get("schema_int.lt")).toContain(
            "export fn is_distinct_from(c: IntColumn, v: Int) -> Expr",
        );
        expect(byName.get("schema_enum_role.lt")).toContain(
            "export fn is_not_distinct_from(c: RoleColumn, v: Role) -> Expr",
        );
        expect(byName.get("schema_str.lt")).toContain(
            "export fn ilike(c: StrColumn, v: Str) -> Expr",
        );
        expect(byName.get("schema_bool.lt")).not.toContain("export fn gt");
        expect(byName.get("schema_enum_role.lt")).toContain('Role.Admin => "admin"');
        expect(byName.get("schema_enum_role.lt")).toContain(
            "export fn eq(c: RoleColumn, v: Role) -> Expr",
        );
    });

    test("emits forward and inverse relation bindings", () => {
        const relations = byName.get("schema_relations.lt")!;
        expect(relations).toContain("export struct RelationMeta");
        expect(relations).toContain("export let users_organizations: RelationMeta");
        expect(relations).toContain("export let organizations_users: RelationMeta");
        expect(relations).toContain('from_table: "users"');
        expect(relations).toContain('from_column: "orgId"');
        expect(relations).toContain('to_table: "organizations"');
        expect(relations).toContain('on_delete: "Cascade"');
        expect(relations).toContain(
            'export let organizations_users: RelationMeta = RelationMeta(\n    name: "UserToOrganization",\n    from_table: "organizations",\n    from_column: "id",\n    from_schema: "public",\n    to_table: "users",\n    to_column: "orgId",',
        );
        expect(relations).toContain("export let all_relations: List<RelationMeta>");
    });

    test("emits composite relation bindings with ordered columns", () => {
        const document = structuredClone(fixture);
        const user = document.datamodel.models.find((model) => model.name === "User")!;
        const relation = user.fields.find((field) => field.kind === "object")!;
        relation.relationFromFields = ["orgId", "email"];
        relation.relationToFields = ["id", "name"];

        const { schema, unsupported } = buildSchemaIR(document, { prismaVersion: "7.10.1" });
        const relations = emitLt(schema).find((file) => file.name === "schema_relations.lt")!;

        expect(relations.content).toContain("export struct CompositeRelationMeta");
        expect(relations.content).toContain("export let users_organizations: CompositeRelationMeta");
        expect(relations.content).toContain('from_columns: ["orgId", "email"]');
        expect(relations.content).toContain('to_columns: ["id", "name"]');
        expect(relations.content).toContain("export let all_composite_relations");
        expect(relations.content).not.toContain("export let all_relations");
        expect(unsupported.entries.some((entry) => entry.kind === "foreign-key")).toBe(false);
    });

    test("emits index and composite unique metadata", () => {
        const meta = byName.get("schema_meta.lt")!;
        expect(meta).toContain("export struct IndexMeta");
        expect(meta).toContain("indexes: List<IndexMeta>");

        const tables = byName.get("schema_tables.lt")!;
        expect(tables).toContain('name: "users_email_org_id_key"');
        expect(tables).toContain('columns: ["email", "orgId"]');
        expect(tables).toContain('name: "users_email_idx"');
        expect(tables).toContain("unique: false");
    });

    test("emits nullable column packages with optional assignments", () => {
        const nullableStr = byName.get("schema_nullable_str.lt")!;
        expect(nullableStr).toContain("export struct NullableStrColumn");
        expect(nullableStr).toContain(
            "export fn assign(c: NullableStrColumn, v: Option<Str>) -> Assignment",
        );
        expect(nullableStr).toContain("Some(item) => Assignment");
        expect(nullableStr).toContain("None => Assignment");
        expect(nullableStr).toContain("export fn like(c: NullableStrColumn, v: Str) -> Expr");
        expect(byName.get("schema_nullable_uuid.lt")).toContain(
            "export struct NullableUuidColumn",
        );
        expect(byName.has("schema_nullable_int.lt")).toBe(false);
    });

    test("emits typed assignments for insert and update", () => {
        expect(byName.get("schema_int.lt")).toContain("export struct IntColumn");
        expect(byName.get("schema_int.lt")).toContain(
            "export fn assign(c: IntColumn, v: Int) -> Assignment",
        );
        expect(byName.get("schema_str.lt")).toContain(
            "export fn assign(c: StrColumn, v: Str) -> Assignment",
        );
        expect(byName.get("schema_bool.lt")).toContain(
            "export fn assign(c: BoolColumn, v: Bool) -> Assignment",
        );
        expect(byName.get("schema_decimal.lt")).toContain(
            "export fn assign(c: DecimalColumn, v: Str) -> Assignment",
        );
        expect(byName.get("schema_enum_role.lt")).toContain(
            "export fn assign(c: RoleColumn, v: Role) -> Assignment",
        );
        expect(byName.get("schema_enum_role.lt")).toContain(
            "Assignment(column: c.column, value: param(v))",
        );
        expect(byName.get("schema_int.lt")).toContain(
            "export fn assign_null(c: IntColumn) -> Assignment",
        );
        expect(byName.get("schema_unsupported.lt")).not.toContain("assign");
        expect(byName.get("schema_table_users.lt")).toContain("export fn alias(t: UsersTable, name: Str) -> UsersTable");
        expect(byName.get("schema_table_users.lt")).toContain("alias: Some(name)");
    });

    test("emits one binding for a self-referential foreign key", () => {
        const document: DmmfDocument = {
            datamodel: {
                enums: [],
                models: [
                    {
                        name: "Category",
                        fields: [
                            scalarField("id", { isId: true }),
                            scalarField("parent_id", { isRequired: false }),
                            objectField("parent", "Category", ["parent_id"], ["id"]),
                        ],
                    },
                ],
            },
        };
        const { schema, unsupported } = buildSchemaIR(document, { prismaVersion: "7.10.1" });
        const relations = emitLt(schema).find((file) => file.name === "schema_relations.lt")!;

        expect(unsupported.entries.some((entry) => entry.kind === "foreign-key")).toBe(false);
        expect(relations.content.match(/export let category_category:/g) ?? []).toHaveLength(1);
        expect(relations.content).toContain("export let category_category: RelationMeta");
    });

    test("disambiguates two self-referential foreign keys", () => {
        const document: DmmfDocument = {
            datamodel: {
                enums: [],
                models: [
                    {
                        name: "Category",
                        fields: [
                            scalarField("id", { isId: true }),
                            scalarField("parent_id", { isRequired: false }),
                            scalarField("mentor_id", { isRequired: false }),
                            objectField("parent", "Category", ["parent_id"], ["id"]),
                            objectField("mentor", "Category", ["mentor_id"], ["id"]),
                        ],
                    },
                ],
            },
        };
        const { schema } = buildSchemaIR(document, { prismaVersion: "7.10.1" });
        const relations = emitLt(schema).find((file) => file.name === "schema_relations.lt")!;

        expect(relations.content).toContain(
            "export let category_category_parent_id: RelationMeta",
        );
        expect(relations.content).toContain(
            "export let category_category_mentor_id: RelationMeta",
        );
    });

    test("reuses the canonical enum type in the nullable enum package", () => {
        const document: DmmfDocument = {
            datamodel: {
                enums: [{ name: "Role", values: [{ name: "ADMIN" }, { name: "USER" }] }],
                models: [
                    {
                        name: "User",
                        fields: [
                            scalarField("id", { isId: true }),
                            enumField("role", "Role"),
                            enumField("backup_role", "Role", { isRequired: false }),
                        ],
                    },
                ],
            },
        };
        const { schema } = buildSchemaIR(document, { prismaVersion: "7.10.1" });
        const files = emitLt(schema);
        const canonical = files.find((file) => file.name === "schema_enum_role.lt")!;
        const nullable = files.find(
            (file) => file.name === "schema_enum_role_nullable.lt",
        )!;

        expect(canonical.content).toContain("export enum Role");
        expect(nullable.content).not.toContain("export enum Role");
        expect(nullable.content).toContain(
            'import schema_enum_role { Role, role_value } "./schema_enum_role.lt"',
        );
        expect(nullable.content).toContain("export struct NullableRoleColumn");
    });

    test("imports an enum package by its stored name", () => {
        const document: DmmfDocument = {
            datamodel: {
                enums: [{ name: "role_2fa", values: [{ name: "USER" }] }],
                models: [
                    {
                        name: "User",
                        fields: [scalarField("id", { isId: true }), enumField("role", "Role2fa")],
                    },
                ],
            },
        };
        const { schema } = buildSchemaIR(document, { prismaVersion: "7.10.1" });
        const files = emitLt(schema);
        const users = files.find((file) => file.name === "schema_table_user.lt")!;

        expect(files.map((file) => file.name)).toContain("schema_enum_role_2fa.lt");
        expect(users.content).toContain(
            'import schema_enum_role_2fa { Role2faColumn } "./schema_enum_role_2fa.lt"',
        );
        expect(users.content).not.toContain("schema_enum_role2fa");
    });

    test("rejects a table named all_table without rejecting all_table_meta", () => {
        const document: DmmfDocument = {
            datamodel: {
                enums: [],
                models: [
                    { name: "AllTable", fields: [scalarField("id", { isId: true })] },
                ],
            },
        };
        const { schema } = buildSchemaIR(document, { prismaVersion: "7.10.1" });
        expect(() => emitLt(schema)).toThrow('table name "all_table" collides');

        const allowed: DmmfDocument = {
            datamodel: {
                enums: [],
                models: [
                    { name: "AllTableMeta", fields: [scalarField("id", { isId: true })] },
                ],
            },
        };
        const built = buildSchemaIR(allowed, { prismaVersion: "7.10.1" });
        expect(() => emitLt(built.schema)).not.toThrow();
    });

    test("rejects a table accessor that collides with the alias helper", () => {
        const document: DmmfDocument = {
            datamodel: {
                enums: [],
                models: [{ name: "Alias", fields: [scalarField("id", { isId: true })] }],
            },
        };
        const { schema } = buildSchemaIR(document, { prismaVersion: "7.10.1" });
        expect(() => emitLt(schema)).toThrow('table accessor "alias" collides');
    });

    test("prefers an explicit unique constraint name", () => {
        const document: DmmfDocument = {
            datamodel: {
                enums: [],
                models: [
                    {
                        name: "User",
                        fields: [
                            scalarField("id", { isId: true }),
                            scalarField("a", { type: "String" }),
                            scalarField("b", { type: "String" }),
                        ],
                        uniqueFields: [["a", "b"]],
                        uniqueIndexes: [{ name: "custom_users_pair_key", fields: ["a", "b"] }],
                    },
                ],
            },
        };
        const { schema } = buildSchemaIR(document, { prismaVersion: "7.10.1" });
        const users = schema.tables.find((table) => table.name === "user")!;

        expect(users.indexes).toContainEqual({
            name: "custom_users_pair_key",
            columns: ["a", "b"],
            unique: true,
        });
        expect(users.indexes).not.toContainEqual({
            name: "user_a_b_key",
            columns: ["a", "b"],
            unique: true,
        });
    });

    test("rejects duplicate generated file names", () => {
        const document: DmmfDocument = {
            datamodel: {
                enums: [
                    { name: "role", values: [{ name: "USER" }] },
                    { name: "role_nullable", values: [{ name: "USER" }] },
                ],
                models: [
                    {
                        name: "User",
                        fields: [
                            scalarField("id", { isId: true }),
                            enumField("role", "Role", { isRequired: false }),
                        ],
                    },
                ],
            },
        };
        const { schema } = buildSchemaIR(document, { prismaVersion: "7.10.1" });
        expect(() => emitLt(schema)).toThrow(
            'generated file "schema_enum_role_nullable.lt" is emitted twice',
        );
    });

    test("disambiguates foreign keys that point in opposite directions", () => {
        const document: DmmfDocument = {
            datamodel: {
                enums: [],
                models: [
                    {
                        name: "User",
                        fields: [
                            scalarField("id", { isId: true }),
                            scalarField("deal_id", { isRequired: false }),
                            objectField("deal", "Deal", ["deal_id"], ["id"]),
                        ],
                    },
                    {
                        name: "Deal",
                        fields: [
                            scalarField("id", { isId: true }),
                            scalarField("user_id", { isRequired: false }),
                            objectField("user", "User", ["user_id"], ["id"]),
                        ],
                    },
                ],
            },
        };
        const { schema } = buildSchemaIR(document, { prismaVersion: "7.10.1" });
        const relations = emitLt(schema).find((file) => file.name === "schema_relations.lt")!;

        for (const name of [
            "user_deal_deal_id",
            "deal_user_deal_id",
            "deal_user_user_id",
            "user_deal_user_id",
        ]) {
            expect(relations.content).toContain(`export let ${name}: RelationMeta`);
        }
    });
});

describe("generated LT compiles", () => {
    test.skipIf(!existsSync(ltBin))(`lt check (${ltBin})`, () => {
        const generated = join(temp, "generated");
        mkdirSync(generated, { recursive: true });
        for (const file of files) writeFileSync(join(generated, file.name), file.content);
        for (const file of [
            "core.lt",
            "sql_core.lt",
            "sql_tag.lt",
            "expr.lt",
            "schema.lt",
            "dialect.lt",
            "relations.lt",
        ]) {
            writeFileSync(
                join(temp, file),
                readFileSync(join(repoRoot, "lt-drizzle-v2/src", file), "utf8"),
            );
        }
        writeFileSync(
            join(temp, "use.lt"),
            `import schema_enum_role { Role } "./generated/schema_enum_role.lt"
import schema_relations { users_organizations } "./generated/schema_relations.lt"
import schema_table_users { users } "./generated/schema_table_users.lt"
import expr { Expr } "./expr.lt"

package use {
  export fn by_id() -> Expr {
    users.id.eq(1)
  }

  export fn relation_name() -> Str {
    users_organizations.from_table
  }

  export fn admins() -> Expr {
    users.role.eq(Role.Admin)
  }

  export fn names() -> Expr {
    users.display_name.like("%a%")
  }

  export fn recent() -> Expr {
    users.created_at.gt("2020-01-01")
  }

  export fn balance() -> Expr {
    users.balance.gte("0")
  }

  export fn external() -> Expr {
    users.external_id.eq("00000000-0000-0000-0000-000000000000")
  }

  export fn columns() -> List<Expr> {
    [users.id, users.role]
  }
}
`,
        );

        const result = Bun.spawnSync({
            cmd: [ltBin, "check", "use.lt"],
            cwd: temp,
            stdout: "pipe",
            stderr: "pipe",
        });

        const stderr = new TextDecoder().decode(result.stderr);
        expect(stderr).toBe("");
        expect(result.exitCode).toBe(0);
    });
});
