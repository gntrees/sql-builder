declare module "virtual:docs" {
  import type { ClientPage } from "../scripts/vite-plugin-docs.ts";

  export const pages: ClientPage[];
  export const sections: { section: string; urls: string[] }[];
}
