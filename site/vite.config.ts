import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { fileRoutes } from "filesystem-routing/vite";
import { defineConfig } from "vite";
import solid from "@solidjs/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { docsContent } from "./scripts/vite-plugin-docs.ts";

const here = dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync(resolve(here, "../package.json"), "utf8")) as { version?: string };
const version = pkg.version ?? "0.0.0";
const src = resolve(here, "src");
const generated = resolve(here, "../generated/drizzle/typescript/src");
const generatedRuntime = resolve(here, "../generated/drizzle/typescript/_lingua_rt/index.ts");

export default defineConfig({
  base: "/",
  resolve: {
    tsconfigPaths: true,
    alias: {
      "~": src,
      $gen: generated,
      $rt: generatedRuntime,
    },
  },
  plugins: [
    docsContent(),
    solid({ start: { renderMode: "async" }, ssr: true, extensions: [".jsx", ".tsx"], diagnostics: true }),
    fileRoutes({ types: true, codeSplitting: false }),
    tailwindcss(),
  ],
  define: {
    __SQL_BUILDER_VERSION__: JSON.stringify(version),
  },
  optimizeDeps: {
    exclude: ["@ui-sdk/core"],
  },
  server: {
    port: 3000,
    fs: {
      allow: [resolve(here, "..")],
    },
  },
  build: {
    target: "esnext",
    assetsInlineLimit: 0,
  },
});
