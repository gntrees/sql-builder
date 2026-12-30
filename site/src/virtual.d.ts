declare module "virtual:docs" {
  export const pages: import("../scripts/vite-plugin-docs.ts").ClientPage[];
  export const sections: { section: string; urls: string[] }[];
}
