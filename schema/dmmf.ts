// Convert a Prisma DMMF document into the schema IR.
//
// This module is intentionally free of Prisma runtime imports so it can be
// tested with a plain JSON fixture. The generator wrapper in
// schema/prisma-generator.mjs passes options.dmmf here.

import {
    compareIdentifiers,
    enumPackageName,
    tableTypeName,
    toPascalCase,
    toSnakeCase,
} from "./naming.ts";
import {
    SCHEMA_IR_VERSION,
    type ColumnIR,
    type DefaultIR,
    type EnumIR,
    type ForeignKeyIR,
    type SchemaBuildResult,
    type SchemaIR,
    type SemanticType,
    type TableIR,
    type UnsupportedEntry,
    type UnsupportedIR,
} from "./types.ts";

type DmmfNativeType = [string, string[]] | null | undefined;

export type DmmfField = {
    name: string;
    dbName?: string | null;
    kind: "scalar" | "object" | "enum" | "unsupported";
    type: string;
    isList: boolean;
    isRequired: boolean;
    isUnique: boolean;
    isId: boolean;
    hasDefaultValue: boolean;
    default?: unknown;
    nativeType?: DmmfNativeType;
    relationName?: string | null;
    relationFromFields?: string[];
    relationToFields?: string[];
    relationOnDelete?: string | null;
    relationOnUpdate?: string | null;
};

export type DmmfModel = {
    name: string;
    dbName?: string | null;
    schema?: string | null;
    fields: DmmfField[];
    primaryKey?: { name?: string | null; fields: string[] } | null;
    uniqueFields?: string[][];
    uniqueIndexes?: { name?: string | null; fields: string[] }[];
};

export type DmmfEnum = {
    name: string;
    dbName?: string | null;
    values: { name: string; dbName?: string | null }[];
};

export type DmmfIndex = {
    model: string;
    name?: string | null;
    dbName?: string | null;
    type?: string;
    fields?: { name: string }[];
};

export type DmmfDocument = {
    datamodel: {
        models: DmmfModel[];
        enums: DmmfEnum[];
        indexes?: DmmfIndex[];
    };
};

export type BuildSchemaOptions = {
    prismaVersion: string;
    dialect?: "postgres";
    /** SQL table names that should not appear in the generated schema. */
    ignoreTables?: string[];
};

type ScalarMapping = {
    type: SemanticType;
    reason?: string;
};

const DIALECT = "postgres" as const;

function nativeName(field: DmmfField): string {
    return field.nativeType?.[0] ?? field.type;
}

function mapScalar(field: DmmfField): ScalarMapping {
    if (field.isList) {
        return { type: "Unsupported", reason: "array/list columns are not supported" };
    }

    if (field.kind === "unsupported") {
        return { type: "Unsupported", reason: "Prisma reports an unsupported column type" };
    }

    const native = nativeName(field);

    if (native === "Uuid") return { type: "Uuid" };
    if (native === "Json" || native === "JsonB") {
        return { type: "Unsupported", reason: "JSON values have no LT value type yet" };
    }
    if (native === "ByteA") {
        return { type: "Unsupported", reason: "binary values have no LT value type yet" };
    }

    switch (field.type) {
        case "Int":
        case "BigInt":
            return { type: "Int" };
        case "Float":
            return { type: "Float" };
        case "Decimal":
            return { type: "Decimal" };
        case "String":
            return { type: "Str" };
        case "Boolean":
            return { type: "Bool" };
        case "DateTime":
            return { type: "Temporal" };
        case "Json":
            return { type: "Unsupported", reason: "JSON values have no LT value type yet" };
        case "Bytes":
            return { type: "Unsupported", reason: "binary values have no LT value type yet" };
        default:
            return {
                type: "Unsupported",
                reason: `no LT mapping for Prisma scalar "${field.type}"`,
            };
    }
}

function normalizeDefault(field: DmmfField): DefaultIR | undefined {
    if (!field.hasDefaultValue) return undefined;
    const value = field.default;

    if (value === null || typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
        return { kind: "literal", value: value as string | number | boolean | null };
    }

    if (typeof value === "object" && value !== null && "name" in value) {
        const named = value as { name: string; args?: unknown[] };
        const args = (named.args ?? []).map((arg) => String(arg));
        switch (named.name) {
            case "autoincrement":
                return { kind: "autoincrement" };
            case "now":
                return { kind: "now" };
            case "uuid":
                return { kind: "uuid", version: args[0] };
            case "cuid":
                return { kind: "cuid", version: args[0] };
            case "dbgenerated":
                return { kind: "dbgenerated", value: args[0] ?? "" };
            default:
                return { kind: "function", name: named.name, args };
        }
    }

    return { kind: "unknown", value: JSON.stringify(value) };
}

function sortEntries(entries: UnsupportedEntry[]): UnsupportedEntry[] {
    const key = (entry: UnsupportedEntry): string =>
        [
            entry.kind,
            entry.schema ?? "",
            entry.table ?? "",
            entry.column ?? "",
            entry.name ?? "",
            (entry.fields ?? []).join(","),
            entry.type ?? "",
            entry.reason,
        ].join("\u0000");

    // A single database feature can be visible through more than one DMMF path
    // (for example @@unique also appears as a unique index). Keep one entry per
    // kind + identity, ignoring the reason text.
    const identity = (entry: UnsupportedEntry): string =>
        [
            entry.kind,
            entry.schema ?? "",
            entry.table ?? "",
            entry.column ?? "",
            entry.name ?? "",
            (entry.fields ?? []).join(","),
            entry.type ?? "",
        ].join("\u0000");

    const seen = new Set<string>();
    return entries
        .slice()
        .sort((a, b) => compareIdentifiers(key(a), key(b)))
        .filter((entry) => {
            const id = identity(entry);
            if (seen.has(id)) return false;
            seen.add(id);
            return true;
        });
}

function assertUnique(values: string[], context: string): void {
    const seen = new Set<string>();
    for (const value of values) {
        const key = value.toLowerCase();
        if (seen.has(key)) {
            throw new Error(`${context}: identifier collision after sanitising "${value}"`);
        }
        seen.add(key);
    }
}

function addTableIndex(table: TableIR, name: string, columns: string[], unique: boolean): void {
    const key = `${unique}\u0000${columns.join(",")}`;
    if (table.indexes.some((index) => `${index.unique}\u0000${index.columns.join(",")}` === key)) {
        return;
    }
    table.indexes.push({ name, columns, unique });
}

export function buildSchemaIR(dmmf: DmmfDocument, options: BuildSchemaOptions): SchemaBuildResult {
    const models = dmmf.datamodel.models ?? [];
    const dmmfEnums = dmmf.datamodel.enums ?? [];
    const ignoredTables = new Set(options.ignoreTables ?? []);
    const unsupported: UnsupportedEntry[] = [];

    const enumByName = new Map<string, DmmfEnum>();
    for (const item of dmmfEnums) {
        enumByName.set(item.name, item);
    }

    const enums: EnumIR[] = dmmfEnums.map((item) => {
        if (item.values.length === 0) {
            throw new Error(`enum ${item.name}: database enums must have at least one value`);
        }
        const values = item.values.map((value) => ({
            name: toPascalCase(value.name),
            dbName: value.dbName ?? value.name,
        }));
        assertUnique(values.map((value) => value.name), `enum ${item.name}`);
        return {
            name: toPascalCase(item.name),
            dbName: item.dbName ?? item.name,
            package: enumPackageName(item.name),
            values,
        };
    });
    assertUnique(enums.map((item) => item.name), "enums");
    assertUnique(enums.map((item) => item.package), "enum packages");

    const enumByNameForLookup = new Map<string, EnumIR>();
    for (const item of enums) enumByNameForLookup.set(item.name, item);

    type ModelInfo = {
        model: DmmfModel;
        table: TableIR;
        columnByField: Map<string, string>;
        supported: boolean;
    };

    const modelInfos = new Map<string, ModelInfo>();
    const tables: TableIR[] = [];

    // Table accessors use the bare SQL name when it is unique. If two schemas
    // expose the same table name, the accessor is prefixed with the schema.
    const tableNameCounts = new Map<string, number>();
    for (const model of models) {
        const dbName = model.dbName ?? model.name;
        if (ignoredTables.has(dbName)) continue;
        const baseName = toSnakeCase(dbName);
        tableNameCounts.set(baseName, (tableNameCounts.get(baseName) ?? 0) + 1);
    }

    for (const model of models) {
        const schema = model.schema ?? "public";
        const dbName = model.dbName ?? model.name;
        if (ignoredTables.has(dbName)) continue;
        const baseName = toSnakeCase(dbName);
        const tableName =
            (tableNameCounts.get(baseName) ?? 0) > 1
                ? toSnakeCase(`${schema}_${dbName}`)
                : baseName;

        const columns: ColumnIR[] = [];
        const columnByField = new Map<string, string>();
        const columnNames: string[] = [];

        for (const field of model.fields) {
            if (field.kind === "object") continue;

            const columnName = toSnakeCase(field.name);
            if (columnByField.has(field.name)) {
                throw new Error(`table ${tableName}: duplicate field ${field.name}`);
            }
            columnByField.set(field.name, columnName);
            columnNames.push(columnName);

            const defaultIR = normalizeDefault(field);
            const base = {
                name: columnName,
                dbName: field.dbName ?? field.name,
                nullable: !field.isRequired,
                unique: field.isUnique,
                ...(defaultIR ? { default: defaultIR } : {}),
            };

            if (field.kind === "enum") {
                if (field.isList) {
                    columns.push({ ...base, type: "Unsupported", nativeType: nativeName(field) });
                    unsupported.push({
                        kind: "column-type",
                        table: tableName,
                        column: columnName,
                        type: nativeName(field),
                        reason: "array/list columns are not supported",
                    });
                    continue;
                }
                const enumIR = enumByNameForLookup.get(toPascalCase(field.type));
                if (!enumIR) {
                    columns.push({
                        ...base,
                        type: "Unsupported",
                        nativeType: nativeName(field),
                    });
                    unsupported.push({
                        kind: "column-type",
                        table: tableName,
                        column: columnName,
                        type: nativeName(field),
                        reason: `enum "${field.type}" was not present in the DMMF enum list`,
                    });
                    continue;
                }
                columns.push({ ...base, type: "Enum", nativeType: nativeName(field), enum: enumIR.name });
                continue;
            }

            const mapping = mapScalar(field);
            columns.push({ ...base, type: mapping.type, nativeType: nativeName(field) });
            if (mapping.type === "Unsupported") {
                unsupported.push({
                    kind: "column-type",
                    table: tableName,
                    column: columnName,
                    type: nativeName(field),
                    reason: mapping.reason ?? "unsupported column type",
                });
            }
        }

        assertUnique(columnNames, `table ${tableName}`);

        const primaryKey: string[] = [];
        if (model.primaryKey && model.primaryKey.fields.length > 0) {
            for (const fieldName of model.primaryKey.fields) {
                const column = columnByField.get(fieldName);
                if (!column) {
                    unsupported.push({
                        kind: "unique-constraint",
                        table: tableName,
                        name: model.primaryKey.name ?? undefined,
                        fields: model.primaryKey.fields,
                        reason: `primary key references unknown field "${fieldName}"`,
                    });
                    continue;
                }
                primaryKey.push(column);
            }
        } else {
            for (const field of model.fields) {
                if (field.isId) {
                    const column = columnByField.get(field.name);
                    if (column) primaryKey.push(column);
                }
            }
        }

        const table: TableIR = {
            model: model.name,
            name: tableName,
            dbName,
            schema,
            primaryKey,
            columns,
            indexes: [],
        };
        const toDbColumns = (fields: string[]): string[] =>
            fields.map((fieldName) => {
                const accessor = columnByField.get(fieldName) ?? fieldName;
                return columns.find((column) => column.name === accessor)?.dbName ?? accessor;
            });

        // Prefer the explicit constraint name when a `@@unique` is also
        // reported as a unique index: `addTableIndex` keeps the first name.
        for (const index of model.uniqueIndexes ?? []) {
            if (index.fields.length > 1) {
                const dbColumns = toDbColumns(index.fields);
                addTableIndex(
                    table,
                    index.name ?? toSnakeCase(`${dbName}_${dbColumns.join("_")}_key`),
                    dbColumns,
                    true,
                );
            } else if (index.fields.length === 1) {
                const columnName = columnByField.get(index.fields[0]!);
                const column = columns.find((item) => item.name === columnName);
                if (column) column.unique = true;
            }
        }

        for (const fields of model.uniqueFields ?? []) {
            if (fields.length > 1) {
                const dbColumns = toDbColumns(fields);
                addTableIndex(
                    table,
                    toSnakeCase(`${dbName}_${dbColumns.join("_")}_key`),
                    dbColumns,
                    true,
                );
            } else if (fields.length === 1) {
                const columnName = columnByField.get(fields[0]!);
                const column = columns.find((item) => item.name === columnName);
                if (column) column.unique = true;
            }
        }

        tables.push(table);
        modelInfos.set(model.name, { model, table, columnByField, supported: true });
    }

    assertUnique(tables.map((table) => table.name), "tables");
    assertUnique(tables.map((table) => tableTypeName(table.name)), "table type names");

    for (const index of dmmf.datamodel.indexes ?? []) {
        // Primary keys and unique constraints are handled above; recording them
        // again as indexes only creates duplicates.
        if (index.type === "id" || index.type === "unique") continue;
        const info = modelInfos.get(index.model);
        if (!info) continue;
        const dbColumns = (index.fields ?? []).map((field) => {
            const accessor = info.columnByField.get(field.name) ?? toSnakeCase(field.name);
            return info.table.columns.find((column) => column.name === accessor)?.dbName ?? accessor;
        });
        if (dbColumns.length === 0) continue;
        addTableIndex(
            info.table,
            index.dbName ?? index.name ?? toSnakeCase(`${info.table.dbName}_${dbColumns.join("_")}_idx`),
            dbColumns,
            false,
        );
    }

    for (const table of tables) {
        table.indexes.sort((left, right) => {
            const leftKey = `${left.name}\u0000${left.columns.join(",")}\u0000${left.unique}`;
            const rightKey = `${right.name}\u0000${right.columns.join(",")}\u0000${right.unique}`;
            return compareIdentifiers(leftKey, rightKey);
        });
    }

    const foreignKeys: ForeignKeyIR[] = [];
    const seenForeignKeys = new Set<string>();

    for (const model of models) {
        const info = modelInfos.get(model.name);
        if (!info?.supported) continue;

        for (const field of model.fields) {
            if (field.kind !== "object") continue;
            if (!field.relationFromFields || field.relationFromFields.length === 0) continue;
            if (!field.relationToFields || field.relationToFields.length === 0) continue;

            const target = modelInfos.get(field.type);
            if (!target?.supported) {
                unsupported.push({
                    kind: "foreign-key",
                    table: info.table.name,
                    name: field.relationName ?? undefined,
                    reason: `relation target "${field.type}" is not an emitted table`,
                });
                continue;
            }

            const fromColumns = field.relationFromFields.map(
                (name) => info.columnByField.get(name) ?? name,
            );
            const toColumns = field.relationToFields.map(
                (name) => target.columnByField.get(name) ?? name,
            );

            const key = `${info.table.name}(${fromColumns.join(",")})->${target.table.name}(${toColumns.join(",")})`;
            if (seenForeignKeys.has(key)) continue;
            seenForeignKeys.add(key);

            foreignKeys.push({
                name: field.relationName ?? `${info.table.name}_${fromColumns.join("_")}_${target.table.name}`,
                fromTable: info.table.name,
                fromColumns,
                toTable: target.table.name,
                toColumns,
                ...(field.relationOnDelete ? { onDelete: field.relationOnDelete } : {}),
                ...(field.relationOnUpdate ? { onUpdate: field.relationOnUpdate } : {}),
            });
        }
    }

    tables.sort((a, b) => compareIdentifiers(a.name, b.name));
    enums.sort((a, b) => compareIdentifiers(a.package, b.package));
    foreignKeys.sort((a, b) => {
        const left = `${a.fromTable}\u0000${a.fromColumns.join(",")}\u0000${a.toTable}`;
        const right = `${b.fromTable}\u0000${b.fromColumns.join(",")}\u0000${b.toTable}`;
        return compareIdentifiers(left, right);
    });

    const schema: SchemaIR = {
        version: SCHEMA_IR_VERSION,
        generator: "prisma-lt",
        dialect: DIALECT,
        prismaVersion: options.prismaVersion,
        tables,
        enums,
        foreignKeys,
    };

    const unsupportedIR: UnsupportedIR = {
        version: SCHEMA_IR_VERSION,
        entries: sortEntries(unsupported),
    };

    return { schema, unsupported: unsupportedIR };
}
