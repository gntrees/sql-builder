import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  ORIGIN,
  llmsFull,
  llmsIndex,
  robots,
  searchIndex,
  sitemap,
} from "./artifacts.ts";
import { loadPages } from "./content.ts";

const siteRoot = fileURLToPath(new URL("..", import.meta.url));
const dist = resolve(siteRoot, "dist");
const clientDir = resolve(dist, "client");
const serverDir = resolve(dist, "server");
const viteBin = resolve(siteRoot, "node_modules/.bin/vite");

type Rendered = { body: string; head: string; hydrationScript: string };
type ServerEntry = { render: (url: string) => Rendered };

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

function writeFile(path: string, contents: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, contents);
}

function outputPath(url: string): string {
  const clean = url.replace(/^\/+|\/+$/g, "");
  if (clean === "") return join(clientDir, "index.html");
  return join(clientDir, clean, "index.html");
}

async function main(): Promise<void> {
  const generatedEntry = resolve(siteRoot, "../generated/drizzle/typescript/src/db.ts");
  if (!existsSync(generatedEntry)) {
    throw new Error(
      "generated/drizzle/typescript is missing. Run `pnpm run drizzle:build` (with LT_BIN set or lt on PATH) before building the site; the home demo imports the emitted TypeScript package.",
    );
  }

  rmSync(dist, { recursive: true, force: true });

  console.log("build: client bundle");
  runVite(["build", "--outDir", "dist/client"]);

  console.log("build: server bundle");
  runVite(["build", "--ssr", "src/entry-server.tsx", "--outDir", "dist/server"]);

  const pages = await loadPages(resolve(siteRoot, "content"), siteRoot);
  const serverEntry = (await import(
    pathToFileURL(join(serverDir, "entry-server.js")).href
  )) as ServerEntry;

  const template = readFileSync(join(clientDir, "index.html"), "utf8");
  if (!template.includes('<div id="app"></div>')) {
    throw new Error("client/index.html is missing the #app mount point");
  }

  function documentFor(url: string, title: string): string {
    const { body, head, hydrationScript } = serverEntry.render(url);
    return template
      .replace("<title>sql-builder</title>", `<title>${title.replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</title>`)
      .replace("</head>", `${head}${hydrationScript}</head>`)
      .replace('<div id="app"></div>', `<div id="app">${body}</div>`);
  }

  console.log("build: prerender pages");
  const routes = [
    { url: "/", title: "sql-builder — typed tables and one query builder for TS, Python, Go" },
    { url: "/playground", title: "Playground — sql-builder" },
    ...pages.map((page) => ({ url: page.url, title: `${page.title} — sql-builder` })),
  ];

  for (const route of routes) {
    writeFile(outputPath(route.url), documentFor(route.url, route.title));
  }

  for (const page of pages) {
    writeFile(join(clientDir, page.url.replace(/^\/+/, ""), "index.md"), page.raw);
  }

  writeFile(join(clientDir, "404.html"), documentFor("/404", "Page not found — sql-builder"));
  writeFile(join(clientDir, "llms.txt"), llmsIndex(pages));
  writeFile(join(clientDir, "llms-full.txt"), llmsFull(pages));
  writeFile(join(clientDir, "sitemap.xml"), sitemap(pages));
  writeFile(join(clientDir, "robots.txt"), robots());
  writeFile(join(clientDir, "search.json"), searchIndex(pages));

  writeFile(join(clientDir, "CNAME"), "sql-builder.gntrees.com\n");
  writeFile(join(clientDir, ".nojekyll"), "");

  const galleries = [
    { from: resolve(siteRoot, "../drizzle/playground/out"), to: join(clientDir, "playground/drizzle") },
    { from: resolve(siteRoot, "../schema/playground/out"), to: join(clientDir, "playground/schema") },
  ];
  for (const gallery of galleries) {
    if (!existsSync(join(gallery.from, "index.html"))) {
      console.warn(`build: skipping gallery ${gallery.from} (not built)`);
      continue;
    }
    cpSync(gallery.from, gallery.to, { recursive: true });
    console.log(`build: copied gallery → ${gallery.to}`);
  }

  console.log(`build: ${routes.length} routes, ${pages.length} content pages → ${clientDir}`);
  console.log(`build: canonical origin ${ORIGIN}`);
}

await main();
