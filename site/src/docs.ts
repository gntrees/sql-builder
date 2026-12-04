import { pages, sections } from "virtual:docs";
import type { ClientPage } from "../scripts/vite-plugin-docs.ts";

export { pages, sections };
export type { ClientPage };

export function normalizeUrl(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, "");
  if (trimmed === "") return "/";
  return `${trimmed}/`;
}

export function pageByUrl(url: string): ClientPage | undefined {
  const normalized = normalizeUrl(url);
  return pages.find((page) => page.url === normalized);
}

export function pageBySlug(slug: string): ClientPage | undefined {
  return pages.find((page) => page.slug === slug);
}
