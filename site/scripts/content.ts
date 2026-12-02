import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import matter from "gray-matter";
import { prepareHighlighter, renderMarkdown, type Heading } from "./markdown.ts";

export type Stability = "stable" | "experimental" | "draft";

export type DocPage = {
  slug: string;
  url: string;
  title: string;
  summary: string;
  section: string;
  order: number;
  audience: string;
  prerequisites: string[];
  related: { title: string; url: string }[];
  symbols: string[];
  stability: Stability;
  html: string;
  headings: Heading[];
  raw: string;
  source: string;
};

const STABILITY: ReadonlySet<string> = new Set(["stable", "experimental", "draft"]);

function walk(directory: string): string[] {
  const entries: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) entries.push(...walk(path));
    else if (entry.isFile() && entry.name.endsWith(".md")) entries.push(path);
  }
  return entries;
}

function asString(value: unknown, field: string, file: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${file}: front-matter field "${field}" must be a non-empty string`);
  }
  return value.trim();
}

function asStringArray(value: unknown, field: string, file: string): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    throw new Error(`${file}: front-matter field "${field}" must be a list of strings`);
  }
  return value.map((item) => String(item));
}

function asRelated(value: unknown, field: string, file: string): { title: string; url: string }[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    throw new Error(`${file}: front-matter field "${field}" must be a list of {title, url}`);
  }
  return value.map((item) => {
    if (typeof item !== "object" || item === null) {
      throw new Error(`${file}: "${field}" entries must be {title, url}`);
    }
    const record = item as Record<string, unknown>;
    return {
      title: asString(record["title"], `${field}.title`, file),
      url: asString(record["url"], `${field}.url`, file),
    };
  });
}

function asOrder(value: unknown, file: string): number {
  if (value === undefined) return 100;
  const order = Number(value);
  if (!Number.isFinite(order)) {
    throw new Error(`${file}: "order" must be a number`);
  }
  return order;
}

function toUrl(slug: string): string {
  if (slug === "index") return "/";
  if (slug.endsWith("/index")) return `/${slug.slice(0, -"/index".length)}/`;
  return `/${slug}/`;
}

export async function loadPages(contentDir: string, siteRoot: string): Promise<DocPage[]> {
  await prepareHighlighter();

  const files = walk(contentDir).sort();
  const pages: DocPage[] = [];

  for (const file of files) {
    const source = readFileSync(file, "utf8");
    const parsed = matter(source);
    const data = parsed.data as Record<string, unknown>;
    const display = relative(siteRoot, file);

    const slug = relative(contentDir, file).replace(/\.md$/, "").split(sep).join("/");
    const stabilityValue = data["stability"] === undefined ? "stable" : String(data["stability"]);
    if (!STABILITY.has(stabilityValue)) {
      throw new Error(`${display}: "stability" must be one of stable, experimental, draft`);
    }

    const { html, headings } = renderMarkdown(parsed.content);

    pages.push({
      slug,
      url: toUrl(slug),
      title: asString(data["title"], "title", display),
      summary: asString(data["summary"], "summary", display),
      section: data["section"] === undefined ? "Documentation" : asString(data["section"], "section", display),
      order: asOrder(data["order"], display),
      audience: data["audience"] === undefined ? "developers" : asString(data["audience"], "audience", display),
      prerequisites: asStringArray(data["prerequisites"], "prerequisites", display),
      related: asRelated(data["related"], "related", display),
      symbols: asStringArray(data["symbols"], "symbols", display),
      stability: stabilityValue as Stability,
      html,
      headings,
      raw: source,
      source: display,
    });
  }

  if (pages.length === 0) {
    throw new Error(`${contentDir}: no markdown pages found`);
  }

  const urls = new Set<string>();
  for (const page of pages) {
    if (urls.has(page.url)) throw new Error(`${page.source}: duplicate url ${page.url}`);
    urls.add(page.url);
  }

  return pages.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
}

export function groupBySection(pages: Pick<DocPage, "section" | "url">[]): {
  section: string;
  urls: string[];
}[] {
  const sections = new Map<string, string[]>();
  for (const page of pages) {
    const group = sections.get(page.section) ?? [];
    group.push(page.url);
    sections.set(page.section, group);
  }
  return [...sections.entries()].map(([section, urls]) => ({ section, urls }));
}
