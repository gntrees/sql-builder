import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ORIGIN, llmsFull, llmsIndex, robots, searchIndex, sitemap } from "./artifacts.ts";
import { loadPages } from "./content.ts";

type ServerHandler = {
  handleRequest: (request: Request) => Promise<Response>;
};

function writeFile(path: string, contents: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, contents);
}

function outputPath(clientDir: string, url: string): string {
  const clean = url.replace(/^\/+|\/+$/g, "");
  if (clean === "") return join(clientDir, "index.html");
  return join(clientDir, clean, "index.html");
}

export async function prerender(): Promise<void> {
  const siteRoot = fileURLToPath(new URL("..", import.meta.url));
  const clientDir = resolve(siteRoot, "dist/client");
  const serverEntry = resolve(siteRoot, "dist/server/server.js");
  if (!existsSync(serverEntry)) {
    throw new Error("dist/server/server.js is missing; run `vite build` first");
  }

  const server = (await import(pathToFileURL(serverEntry).href)) as ServerHandler;
  if (typeof server.handleRequest !== "function") {
    throw new Error("dist/server/server.js does not export handleRequest");
  }

  const pages = await loadPages(resolve(siteRoot, "content"), siteRoot);

  async function htmlFor(url: string): Promise<string> {
    const response = await server.handleRequest(
      new Request(`${ORIGIN}${url}`, { headers: { accept: "text/html" } }),
    );
    if (!response.ok) {
      throw new Error(`prerender: ${url} answered HTTP ${response.status}`);
    }
    return response.text();
  }

  console.log("build: prerender pages");
  const routes = [
    "/",
    "/playground",
    ...pages.map((page) => page.url),
  ];

  for (const route of routes) {
    writeFile(outputPath(clientDir, route), await htmlFor(route));
  }

  for (const page of pages) {
    writeFile(join(clientDir, page.url.replace(/^\/+/, ""), "index.md"), page.raw);
  }

  writeFile(join(clientDir, "404.html"), await htmlFor("/404"));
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
