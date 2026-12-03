import { resolve } from "node:path";
import type { Plugin } from "vite";
import { groupBySection, loadPages, type DocPage } from "./content.ts";

const MODULE_ID = "virtual:docs";
const RESOLVED_ID = `\0${MODULE_ID}`;

export type ClientPage = Omit<DocPage, "raw">;

function serialize(value: unknown): string {
  return JSON.stringify(value)
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029")
    .replaceAll("</script", "<\\/script");
}

export function docsContent(): Plugin {
  let root = process.cwd();

  return {
    name: "docs-content",
    configResolved(config) {
      root = config.root;
    },
    resolveId(id) {
      if (id === MODULE_ID) return RESOLVED_ID;
      return undefined;
    },
    async load(id) {
      if (id !== RESOLVED_ID) return undefined;
      const pages = await loadPages(resolve(root, "content"), root);
      const clientPages: ClientPage[] = pages.map(({ raw: _raw, ...page }) => page);
      const sections = groupBySection(clientPages);
      return [
        `export const pages = ${serialize(clientPages)};`,
        `export const sections = ${serialize(sections)};`,
      ].join("\n");
    },
    configureServer(server) {
      const contentDir = resolve(root, "content");
      server.watcher.add(contentDir);
      server.watcher.on("all", (event, file) => {
        if (event === "change" || event === "add" || event === "unlink") {
          if (!file.startsWith(contentDir)) return;
          const module = server.moduleGraph.getModuleById(RESOLVED_ID);
          if (module) server.moduleGraph.invalidateModule(module);
          server.ws.send({ type: "full-reload" });
        }
      });
    },
  };
}
