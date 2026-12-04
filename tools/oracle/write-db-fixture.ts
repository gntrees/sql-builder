// Merges recorded DB statements and pins them to the generated TypeScript
// package hash. Invoked by `tools/oracle/record-db.sh`.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

const root = join(import.meta.dirname, "../..");
const records = process.env.RECORDS;
if (!records) throw new Error("RECORDS is required");

function walk(dir: string, base = dir): string[] {
    const found: string[] = [];
    for (const name of readdirSync(dir).sort()) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) found.push(...walk(path, base));
        else found.push(relative(base, path).split(sep).join("/"));
    }
    return found;
}

const packageRoot = join(root, "generated/drizzle/typescript");
const hash = createHash("sha256");
for (const file of walk(packageRoot).sort()) {
    hash.update(file);
    hash.update("\0");
    hash.update(readFileSync(join(packageRoot, file)));
    hash.update("\0");
}

const statements = records
    .split(",")
    .flatMap((path) => JSON.parse(readFileSync(path, "utf8")).statements as unknown[]);
const fixture = { version: 1, hash: hash.digest("hex"), statements };
writeFileSync(
    join(root, "drizzle/parity/db.fixtures.json"),
    `${JSON.stringify(fixture, null, 2)}\n`,
);
console.log(`wrote ${statements.length} statement(s), package ${fixture.hash.slice(0, 12)}`);
