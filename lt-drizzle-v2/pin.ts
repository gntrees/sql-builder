// Compiler pin for the drizzle-v2 port.
//
// `lt` has no version command, so the pin is behavioural: build a small probe
// that exercises the compiler features the port relies on (embed fields,
// one-step widening, enums and lists) and hash the emitted package. A compiler
// that produces different output fails the gate until the pin is bumped on
// purpose.
//
//   bun lt-drizzle-v2/pin.ts [lt-binary]           verify
//   bun lt-drizzle-v2/pin.ts --write [lt-binary]   record a new pin
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, sep } from "node:path";

const root = join(import.meta.dir, "..");
const pinDir = join(root, "lt-drizzle-v2", "pin");
const probe = join(pinDir, "probe.lt");
const pinFile = join(pinDir, "probe.sha256");

function findLt(): string {
    const candidates = [
        process.env.LT_BIN,
        join(root, ".lt/bin/lt"),
        join(root, "..", "gntrees-lingua-tungga", "target", "release", "lt"),
        Bun.which("lt"),
    ];
    for (const candidate of candidates) {
        if (candidate && statSync(candidate, { throwIfNoEntry: false })?.isFile()) return candidate;
    }
    return "lt";
}

function walk(dir: string, base = dir): string[] {
    const found: string[] = [];
    for (const name of readdirSync(dir).sort()) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) found.push(...walk(path, base));
        else found.push(relative(base, path).split(sep).join("/"));
    }
    return found;
}

function digestOf(dir: string): string {
    const hash = createHash("sha256");
    for (const rel of walk(dir)) {
        hash.update(rel);
        hash.update("\0");
        hash.update(readFileSync(join(dir, rel)));
        hash.update("\0");
    }
    return hash.digest("hex");
}

const args = process.argv.slice(2);
const write = args.includes("--write");
const ltBin = args.find((arg) => !arg.startsWith("--")) ?? findLt();

const out = mkdtempSync(join(tmpdir(), "lt-pin-"));
try {
    const run = Bun.spawnSync([ltBin, "build", "-t", "ts", probe, "--out", out], {
        cwd: root,
        stdout: "pipe",
        stderr: "pipe",
    });
    if (run.exitCode !== 0) {
        console.error(`pin: \`${ltBin} build\` failed on the probe`);
        console.error(run.stdout.toString());
        console.error(run.stderr.toString());
        process.exit(1);
    }
    const digest = digestOf(out);
    if (write) {
        writeFileSync(pinFile, `${digest}\n`);
        console.log(`pin: recorded ${digest} for ${ltBin}`);
    } else {
        let expected = "";
        try {
            expected = readFileSync(pinFile, "utf8").trim();
        } catch {
            console.error(`pin: ${relative(root, pinFile)} is missing; run \`bun lt-drizzle-v2/pin.ts --write\``);
            process.exit(1);
        }
        if (digest !== expected) {
            console.error(`pin: ${ltBin} does not match the pinned compiler`);
            console.error(`  expected ${expected} (lt-drizzle-v2/pin/probe.sha256)`);
            console.error(`  actual   ${digest}`);
            console.error("  bump the pin deliberately: bun lt-drizzle-v2/pin.ts --write");
            process.exit(1);
        }
        console.log(`pin: ${ltBin} matches ${digest.slice(0, 12)}`);
    }
} finally {
    rmSync(out, { recursive: true, force: true });
}
