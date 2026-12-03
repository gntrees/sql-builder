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

for (const required of ["# sql-builder", "Base URL: https://sql-builder.gntrees.com/", "index.md"]) {
  check(llms.includes(required), `llms.txt missing ${required}`);
}

if (existsSync(join(clientDir, "index.html"))) {
  const home = read("index.html");
  check(!home.includes('<div id="app"></div>'), "index.html: home page was not prerendered");
  check(home.includes("Write the schema and the query once"), "index.html: home headline is missing");
  check(home.includes("drizzle-orm@0.44.4"), "index.html: demo comparison is missing");
  check(home.includes('data-demo-ready="true"'), "index.html: demo is missing from the prerendered page");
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
