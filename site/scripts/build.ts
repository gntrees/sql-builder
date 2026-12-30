import { spawnSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { prerender } from "./prerender.ts";

const siteRoot = fileURLToPath(new URL("..", import.meta.url));
const dist = resolve(siteRoot, "dist");
const viteBin = resolve(siteRoot, "node_modules/.bin/vite");

function runVite(args: string[]): void {
  const result = spawnSync(viteBin, args, {
    cwd: siteRoot,
    stdio: "inherit",
    env: { ...process.env, NODE_ENV: "production" },
  });
  if (result.status !== 0) {
    throw new Error(`vite ${args.join(" ")} failed with status ${result.status}`);
  }
}

async function main(): Promise<void> {
  const generatedEntry = resolve(siteRoot, "../generated/drizzle/typescript/src/db.ts");
  if (!existsSync(generatedEntry)) {
    throw new Error(
      "generated/drizzle/typescript is missing. Run `pnpm run drizzle:build` (with LT_BIN set or lt on PATH) before building the site; the home demo imports the emitted TypeScript package.",
    );
  }

  rmSync(dist, { recursive: true, force: true });

  console.log("build: client and server bundles");
  runVite(["build"]);

  await prerender();
}

await main();
