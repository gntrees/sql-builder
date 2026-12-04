import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const siteRoot = fileURLToPath(new URL("..", import.meta.url));
const repoRoot = resolve(siteRoot, "..");
const dist = resolve(siteRoot, "dist/client");
const dryRun = process.argv.includes("--dry-run");

function run(command: string, args: string[], cwd: string): string {
  return execFileSync(command, args, { cwd, encoding: "utf8" }).trim();
}

function requireFile(path: string, hint: string): void {
  if (!existsSync(path)) {
    console.error(`deploy: missing ${path}`);
    console.error(`deploy: ${hint}`);
    process.exit(1);
  }
}

requireFile(join(dist, "index.html"), "run `pnpm run site:build` first");
requireFile(
  join(dist, "playground/drizzle/index.html"),
  "run `pnpm run playground` and `pnpm run schema:playground` before building the site",
);
requireFile(
  join(dist, "playground/schema/index.html"),
  "run `pnpm run playground` and `pnpm run schema:playground` before building the site",
);

const remote = run("git", ["remote", "get-url", "origin"], repoRoot);
const sha = run("git", ["rev-parse", "--short", "HEAD"], siteRoot);
const branch = "gh-pages";

const staging = mkdtempSync(join(tmpdir(), "sql-builder-pages-"));
try {
  cpSync(dist, staging, { recursive: true });

  run("git", ["init", "-q", "-b", branch], staging);
  run("git", ["add", "-A"], staging);
  run(
    "git",
    [
      "-c",
      "user.name=sql-builder deploy",
      "-c",
      "user.email=deploy@sql-builder.invalid",
      "commit",
      "-q",
      "-m",
      `site: build ${sha}`,
    ],
    staging,
  );

  const files = readdirSync(staging).filter((name) => name !== ".git");
  console.log(`deploy: staged ${files.length} entries for ${branch} from ${sha}`);

  if (dryRun) {
    console.log("deploy: dry run, nothing pushed");
  } else {
    run("git", ["remote", "add", "origin", remote], staging);
    run("git", ["push", "--force", "origin", branch], staging);
    console.log(`deploy: pushed ${branch} to ${remote}`);
  }
} finally {
  rmSync(staging, { recursive: true, force: true });
}
