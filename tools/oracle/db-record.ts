// Records every statement the oracle DB tests execute, so the Rust gate can
// replay them without a TypeScript runtime. Used only by the recorder; never by a gate.
import { writeFileSync } from "node:fs";

export type DbStatement = { adapter: string; sql: string; params: unknown[] };
export const dbRecords: DbStatement[] = [];

function sanitize(value: unknown): unknown[] {
    if (!Array.isArray(value)) return [];
    return value.map((item) => {
        if (typeof item === "bigint") return Number(item);
        if (item === undefined) return null;
        if (item instanceof Date) return item.toISOString();
        return item;
    });
}

export function recordSql<T extends object>(sql: T): T {
    if (process.env.RECORD_DB !== "1") return sql;
    const target = sql as T & {
        unsafe: (text: string, params?: unknown[]) => unknown;
        options?: { adapter?: string };
    };
    const original = target.unsafe.bind(sql);
    target.unsafe = (text: string, params?: unknown[]) => {
        dbRecords.push({
            adapter: target.options?.adapter ?? "postgres",
            sql: text,
            params: sanitize(params),
        });
        return original(text, params);
    };
    return sql;
}

export function flushRecords(): void {
    if (process.env.RECORD_DB !== "1") return;
    const path = process.env.RECORD_DB_PATH;
    if (!path) throw new Error("RECORD_DB_PATH is required");
    writeFileSync(path, `${JSON.stringify({ statements: dbRecords }, null, 2)}\n`);
}

if (process.env.RECORD_DB === "1") process.on("exit", flushRecords);
