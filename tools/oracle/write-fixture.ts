// Wraps the recorded differential cases with a hash of the generated
// TypeScript package. The Rust gate rejects the fixture when the package
// changes, forcing a re-record against drizzle.
//
// Invoked by `tools/oracle/record-differential.sh`; not part of the gates.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

const root = join(import.meta.dirname, "../..");
const recordsPath = process.env.RECORDS;
if (!recordsPath) throw new Error("RECORDS is required");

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
const files = walk(packageRoot).sort();
for (const file of files) {
    hash.update(file);
    hash.update("\0");
    hash.update(readFileSync(join(packageRoot, file)));
    hash.update("\0");
}

const records = JSON.parse(readFileSync(recordsPath, "utf8")) as {
    version: number;
    cases: unknown[];
};
const fixture = {
    version: records.version,
    hash: hash.digest("hex"),
    cases: records.cases,
};
writeFileSync(
    join(root, "drizzle/parity/differential.fixtures.json"),
    `${JSON.stringify(fixture, null, 2)}\n`,
);
console.log(`wrote ${fixture.cases.length} case(s), package ${fixture.hash.slice(0, 12)}`);
