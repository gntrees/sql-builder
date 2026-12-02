// Freshness manifest for the parser packages emitted by `bun run generate`.
//
// The parse gate compiles the committed `generated/` tree and compares it with
// committed test cases, so editing `src/parse-body.ts` without regenerating
// compares two stale artifacts with each other and still passes. The manifest
// records the generator inputs and a hash per emitted file; the parse gate
// recomputes them and fails when either side moved on.
//
// `generate.ts` writes the manifest after `generateProject`; `tests/parse.test.ts`
// asserts it is current.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

export type GeneratedManifest = {
    version: 1;
    /** `@gntrees/method-chain` version + resolved lock entry. */
    generator: string;
    /** Hash of the generator inputs under `src/`. */
    sources: string;
    /** sha256 of each emitted file, keyed by its path below the package root. */
    files: Record<string, string>;
};

const root = join(import.meta.dir, "..");
const srcDir = join(root, "src");
const generatedRoot = join(root, "generated", "gntrees-sql-builder");
export const manifestPath = join(generatedRoot, ".manifest.json");

// Files that steer the generator rather than the emitted output: editing them
// does not require a regeneration, so they stay out of the source fingerprint.
const sourceSkip = new Set(["generate.ts", "generated-manifest.ts"]);

function sha256(data: string | Uint8Array): string {
    return createHash("sha256").update(data).digest("hex");
}

function walk(dir: string, base = dir): string[] {
    const found: string[] = [];
    for (const name of readdirSync(dir).sort()) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) {
            found.push(...walk(path, base));
        } else if (path !== manifestPath) {
            found.push(relative(base, path).split(sep).join("/"));
        }
    }
    return found;
}

function generatorPin(): string {
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
        dependencies?: Record<string, string>;
    };
    const spec = pkg.dependencies?.["@gntrees/method-chain"] ?? "missing";
    let resolved = "";
    const lockPath = join(root, "bun.lock");
    if (existsSync(lockPath)) {
        const line = readFileSync(lockPath, "utf8")
            .split("\n")
            .find((row) => row.includes('"@gntrees/method-chain": ['));
        resolved = line?.trim() ?? "";
    }
    return `${spec} ${sha256(resolved).slice(0, 16)}`;
}

export function computeManifest(): GeneratedManifest {
    const inputs = readdirSync(srcDir)
        .filter((name) => name.endsWith(".ts") && !sourceSkip.has(name))
        .sort()
        .map((name) => `${name}\0${readFileSync(join(srcDir, name), "utf8")}`);
    const generator = generatorPin();
    const sources = sha256(`${inputs.join("\n")}\n${generator}`);
    const files: Record<string, string> = {};
    for (const rel of walk(generatedRoot)) {
        files[rel] = sha256(readFileSync(join(generatedRoot, rel)));
    }
    return { version: 1, generator, sources, files };
}

export function writeManifest(): void {
    const manifest = computeManifest();
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
}

/** Throws with an actionable message when `generated/` is not current. */
export function assertGeneratedFresh(): void {
    if (!existsSync(manifestPath)) {
        throw new Error("generated/.manifest.json is missing; run `bun run generate` and commit the result");
    }
    const committed = JSON.parse(readFileSync(manifestPath, "utf8")) as GeneratedManifest;
    const actual = computeManifest();
    const problems: string[] = [];
    if (committed.generator !== actual.generator) {
        problems.push(
            `generator pin changed (${committed.generator} -> ${actual.generator})`,
        );
    }
    if (committed.sources !== actual.sources) {
        problems.push("the generator inputs under src/ changed");
    }
    if (problems.length === 0) {
        const committedNames = Object.keys(committed.files).sort();
        const actualNames = Object.keys(actual.files).sort();
        for (const name of actualNames) {
            if (!(name in committed.files)) problems.push(`new generated file: ${name}`);
            else if (committed.files[name] !== actual.files[name]) {
                problems.push(`hand-edited generated file: ${name}`);
            }
        }
        for (const name of committedNames) {
            if (!(name in actual.files)) problems.push(`missing generated file: ${name}`);
        }
    }
    if (problems.length === 0) return;
    throw new Error(
        `generated packages are stale; run \`bun run generate\` and commit the result\n  - ${problems.join("\n  - ")}`,
    );
}
