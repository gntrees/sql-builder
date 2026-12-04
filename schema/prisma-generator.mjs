// Prisma custom generator: DMMF -> schema/schema.json + schema/unsupported.json
//
// Registered in schema.prisma as:
//
//   generator ltSchema {
//     provider = "node ./schema/prisma-generator.mjs"
//     output   = "./schema"
//   }
//
// Prisma requires a Node entrypoint, so this file stays a thin boundary: it
// hands the DMMF to the Rust CLI, which owns the IR and the LT output.

import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const require = createRequire(import.meta.url);
let prismaVersion = "unknown";
try {
    prismaVersion = require("prisma/package.json").version;
} catch {
    // Keep the fallback below; the generator still works without the package.
}

let generatorHandler;

try {
    const helper = await import("@prisma/generator-helper");
    // The package is CommonJS: Node exposes it under `default`, while Bun also
    // promoted the named export.
    generatorHandler = helper.generatorHandler ?? helper.default?.generatorHandler;
} catch {
    generatorHandler = undefined;
}

if (typeof generatorHandler !== "function") {
    process.stderr.write(
        "prisma-lt: @prisma/generator-helper is not installed. " +
            "Install prisma@7.10.x and @prisma/generator-helper@7.10.x.\n",
    );
    process.exit(1);
}

function outputPath(options) {
    const output = options.generator?.output;
    if (typeof output === "string") return output;
    if (output && typeof output.value === "string") return output.value;
    return "schema";
}

generatorHandler({
    onManifest: () => ({
        defaultOutput: "./schema",
        prettyName: "LT Schema",
        version: "0.1.0",
    }),

    onGenerate: (options) => {
        const ignoreTables = String(options.generator?.config?.ignoreTables ?? "")
            .split(",")
            .map((item) => item.trim())
            .filter((item) => item.length > 0);
        const directory = mkdtempSync(join(tmpdir(), "prisma-lt-"));
        try {
            const dmmfPath = join(directory, "dmmf.json");
            writeFileSync(dmmfPath, JSON.stringify(options.dmmf));

            const version =
                prismaVersion !== "unknown"
                    ? prismaVersion
                    : String(options.version ?? "unknown");
            const args = [
                "run",
                "--quiet",
                "--bin",
                "sql-builder",
                "--",
                "schema",
                "from-dmmf",
                "--dmmf",
                dmmfPath,
                "--out",
                outputPath(options),
                "--prisma-version",
                version,
            ];
            if (ignoreTables.length > 0) {
                args.push("--ignore-tables", ignoreTables.join(","));
            }

            const result = spawnSync("cargo", args, {
                cwd: repoRoot,
                stdio: ["ignore", "inherit", "inherit"],
            });
            if (result.status !== 0) {
                throw new Error(`prisma-lt: sql-builder schema from-dmmf failed (${result.status})`);
            }
        } finally {
            rmSync(directory, { recursive: true, force: true });
        }
    },
});
