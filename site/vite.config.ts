import { fileURLToPath } from "node:url";
import solid from "@solidjs/vite-plugin";
import { defineConfig } from "vite";
import { docsContent } from "./scripts/vite-plugin-docs.ts";

const src = fileURLToPath(new URL("./src", import.meta.url));
const generated = fileURLToPath(new URL("../generated/drizzle/typescript/src", import.meta.url));
const generatedRuntime = fileURLToPath(new URL("../generated/drizzle/typescript/_lingua_rt/index.ts", import.meta.url));

export default defineConfig({
  plugins: [docsContent(), solid({ ssr: true })],
  resolve: {
    alias: {
      "~": src,
      $gen: generated,
      $rt: generatedRuntime,
    },
  },
  server: {
    fs: {
      allow: [fileURLToPath(new URL("..", import.meta.url))],
    },
  },
  optimizeDeps: {
    exclude: ["@ui-sdk/core"],
  },
  build: {
    target: "es2022",
  },
});
