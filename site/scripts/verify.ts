import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadPages } from "./content.ts";

const siteRoot = fileURLToPath(new URL("..", import.meta.url));
const clientDir = resolve(siteRoot, "dist/client");

const failures: string[] = [];

function check(condition: boolean, message: string): void {
  if (!condition) failures.push(message);
}

function read(path: string): string {
  return readFileSync(join(clientDir, path), "utf8");
}

const pages = await loadPages(resolve(siteRoot, "content"), siteRoot);
const llms = read("llms.txt");

check(existsSync(join(clientDir, "index.html")), "missing index.html");
check(existsSync(join(clientDir, "404.html")), "missing 404.html");check(existsSync(join(clientDir, "llms-full.txt")), "missing llms-full.txt");
check(existsSync(join(clientDir, "search.json")), "missing search.json");
check(existsSync(join(clientDir, "CNAME")), "missing CNAME");
check(existsSync(join(clientDir, ".nojekyll")), "missing .nojekyll");
check(existsSync(join(clientDir, "favicon.svg")), "missing favicon.svg");
check(existsSync(join(clientDir, "brand/tree.svg")), "missing brand/tree.svg");
check(existsSync(join(clientDir, "brand/tree-mark.svg")), "missing brand/tree-mark.svg");

for (const page of pages) {
  const path = page.url.replace(/^\/+|\/+$/g, "");
  const htmlPath = path === "" ? "index.html" : join(path, "index.html");
  const mdPath = path === "" ? "index.md" : join(path, "index.md");

  check(existsSync(join(clientDir, htmlPath)), `${page.source}: missing ${htmlPath}`);
  check(existsSync(join(clientDir, mdPath)), `${page.source}: missing Markdown twin ${mdPath}`);
  check(llms.includes(`${page.url}index.md`), `llms.txt does not list ${page.url}`);

  if (!existsSync(join(clientDir, htmlPath))) continue;
  const html = read(htmlPath);
  check(html.includes(`<h1`) , `${htmlPath}: no server-rendered heading`);
  check(!html.includes('<div id="app"></div>'), `${htmlPath}: app shell was not prerendered`);
  check(!html.includes("<title>sql-builder</title>"), `${htmlPath}: template title was not replaced`);
  check(html.includes("<title>"), `${htmlPath}: no <title> in the served HTML`);
}

for (const required of ["# sql-builder", "Base URL: https://sql-builder.gntrees.com/", "## Use it", "index.md"]) {
  check(llms.includes(required), `llms.txt missing ${required}`);
}

if (existsSync(join(clientDir, "index.html"))) {
  const home = read("index.html");
  check(!home.includes('<div id="app"></div>'), "index.html: home page was not prerendered");
  check(
    home.includes("One SQL builder for three languages."),
    "index.html: home headline is missing",
  );
  check(
    (home.match(/<section\b/g) ?? []).length === 3,
    "index.html: home should contain the hero, graph, and project context sections",
  );
  check(home.includes('data-visual="pipeline"'), "index.html: pipeline graph is missing");
  check(
    home.includes("Postgres") &&
      home.includes("Rendered SQL") &&
      home.includes("[true, 10]") &&
      home.includes("tok-keyword"),
    "index.html: highlighted database SQL example is missing",
  );
  check(
    home.includes("find-active-users.lt") && home.includes("tok-function"),
    "index.html: highlighted Lingua Tungga query example is missing",
  );
  check(
    ["TypeScript", "Python", "Go", "Postgres", "MySQL", "SQLite"].every((target) =>
      home.includes(target),
    ),
    "index.html: target language or database options are missing",
  );
  check(home.includes("<select"), "index.html: language and database dropdowns are missing");
  check(home.includes("Copy agent prompt"), "index.html: copy prompt action is missing");
  check(home.includes("Rebuilding a service in another language"), "index.html: user-focused context is missing");
  check(home.includes("<footer") && !home.includes("Playground"), "index.html: footer is missing or still links to the playground");
  check(!home.includes("Lingua Tungga →"), "index.html: removed masthead note is still present");
  check(!home.includes("See it run"), "index.html: removed demo section is still present");
}

if (process.env["SITE_REQUIRE_PLAYGROUND"] === "1") {
  check(existsSync(join(clientDir, "playground/drizzle/index.html")), "missing playground/drizzle/index.html");
  check(existsSync(join(clientDir, "playground/schema/index.html")), "missing playground/schema/index.html");
}

check(existsSync(join(clientDir, "playground/index.html")), "missing playground page");
if (existsSync(join(clientDir, "playground/index.html"))) {
  const playground = read("playground/index.html");
  check(playground.includes('src="/playground/drizzle/"'), "playground page does not embed the drizzle gallery");
  check(playground.includes('src="/playground/schema/"'), "playground page does not embed the schema gallery");
}

if (failures.length > 0) {
  console.error("site verify failed:");
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}

console.log(`site verify: ${pages.length} pages, llms.txt and Markdown twins present`);
