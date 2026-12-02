import { fileURLToPath } from "node:url";
import solid from "@solidjs/vite-plugin";
import { defineConfig } from "vite";
import { docsContent } from "./scripts/vite-plugin-docs.ts";

const src = fileURLToPath(new URL("./src", import.meta.url));

export default defineConfig({
  plugins: [docsContent(), solid({ ssr: true })],
  resolve: {
    alias: {
      "~": src,
    },
  },
  optimizeDeps: {
    exclude: ["@ui-sdk/core"],
  },
  build: {
    target: "es2022",
  },
});
