import matter from "gray-matter";
import type { DocPage } from "./content.ts";

export const ORIGIN = "https://sql-builder.gntrees.com";
export const SITE_NAME = "sql-builder";

function oneLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function llmsIndex(pages: DocPage[]): string {
  const sections = new Map<string, DocPage[]>();
  for (const page of pages) {
    const group = sections.get(page.section) ?? [];
    group.push(page);
    sections.set(page.section, group);
  }

  const lines = [
    `# ${SITE_NAME}`,
    "",
    "> A Drizzle-compatible SQL builder and schema codegen, sourced in Lingua Tungga. One source emits TypeScript, Python, and Go that produce the same SQL and parameters as drizzle-orm@0.44.4, checked case by case.",
    "",
    `Base URL: ${ORIGIN}/`,
    "",
    "Every page is available twice: as HTML for people, and as Markdown for agents. Append `index.md` to a page URL, or read `llms-full.txt` for the whole corpus in one file.",
    "",
    "## Use it",
    "",
    "- Targets: TypeScript, Python, and Go.",
    "- Dialects: Postgres, MySQL, and SQLite.",
    "- The builder returns SQL text and an ordered parameter list. Your application supplies the driver; it does not open a connection, execute queries, or run migrations.",
    "- Typed table modules come from Prisma DMMF through the schema codegen.",
    "",
  ];

  for (const [section, group] of sections) {
    lines.push(`## ${section}`, "");
    for (const page of group) {
      lines.push(`- [${page.title}](${ORIGIN}${page.url}index.md): ${oneLine(page.summary)}`);
    }
    lines.push("");
  }

  return `${lines.join("\n").trimEnd()}\n`;
}

export function llmsFull(pages: DocPage[]): string {
  const parts = pages.map((page) => {
    const body = matter(page.raw).content.trim();
    return `## ${page.title}\n\nURL: ${ORIGIN}${page.url}\n\n${body}`;
  });
  return `${parts.join("\n\n---\n\n")}\n`;
}

export function sitemap(pages: DocPage[]): string {
  const urls = [...pages.map((page) => page.url), "/404.html"];
  const entries = urls
    .filter((url) => !url.endsWith("404.html"))
    .map((url) => `  <url><loc>${ORIGIN}${url}</loc></url>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>
`;
}

export function robots(): string {
  return `User-agent: *
Allow: /

Sitemap: ${ORIGIN}/sitemap.xml
`;
}

export function searchIndex(pages: DocPage[]): string {
  return JSON.stringify(
    pages.map((page) => ({
      url: page.url,
      title: page.title,
      summary: page.summary,
      section: page.section,
      headings: page.headings.map((heading) => heading.text),
    })),
  );
}
