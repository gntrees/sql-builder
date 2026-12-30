import { Marked, type RendererObject, type Token, type Tokens } from "marked";
import hljs from "highlight.js";

export type Heading = {
  depth: number;
  text: string;
  id: string;
};

hljs.registerLanguage("lt", () => ({
  name: "Lingua Tungga",
  keywords:
    "package import from export api struct enum test break continue return if else for in while match true false None",
  contains: [
    hljs.C_LINE_COMMENT_MODE,
    hljs.C_BLOCK_COMMENT_MODE,
    hljs.QUOTE_STRING_MODE,
    { className: "string", begin: "`", end: "`" },
    { className: "number", begin: "\\b\\d[\\d_]*\\b" },
  ],
}));

hljs.registerLanguage("prisma", () => ({
  name: "Prisma",
  keywords: "model enum datasource generator type view",
  contains: [
    hljs.C_LINE_COMMENT_MODE,
    hljs.C_BLOCK_COMMENT_MODE,
    hljs.QUOTE_STRING_MODE,
    {
      className: "meta",
      begin: "@@?[A-Za-z_][A-Za-z0-9_.]*",
    },
    {
      className: "type",
      begin: "\\b[A-Z][A-Za-z0-9_]*\\b",
    },
    { className: "number", begin: "\\b\\d[\\d_]*\\b" },
  ],
}));

export async function prepareHighlighter(): Promise<void> {
  // highlight.js grammars are registered at module load; kept as an async
  // no-op so the content loader's call sites stay stable.
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function decodeEntities(value: string): string {
  const named: Record<string, string> = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    apos: "'",
    nbsp: " ",
  };
  return value
    .replace(/&#x([0-9a-fA-F]+);/g, (_, code: string) =>
      String.fromCodePoint(Number.parseInt(code, 16)),
    )
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&([a-zA-Z]+);/g, (match, name: string) => named[name] ?? match);
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[`*_~]/g, "")
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/\s+/g, "-");
}

const CALLOUT_LABELS: Record<string, string> = {
  NOTE: "Note",
  TIP: "Tip",
  WARNING: "Warning",
  IMPORTANT: "Important",
};

function stripCalloutInline(tokens: Token[] | undefined): Token[] {
  if (!tokens?.length) return tokens ?? [];
  const [first, ...rest] = tokens;
  if (first?.type !== "text") return tokens;
  const text = first.text.replace(/^\[![A-Z]+\]\s*\n?/, "");
  return [{ ...first, raw: text, text }, ...rest];
}

function calloutPart(token: Tokens.Blockquote): { kind: string; tokens: Token[] } | null {
  const match = /^\[!([A-Z]+)\]\s*/.exec(token.text ?? "");
  if (!match) return null;
  const kind = match[1] ?? "";
  if (!CALLOUT_LABELS[kind]) return null;

  const tokens = [...token.tokens];
  const first = tokens[0];
  if (first?.type === "paragraph") {
    const text = first.text.replace(/^\[![A-Z]+\]\s*\n?/, "");
    tokens[0] = { ...first, text, tokens: stripCalloutInline(first.tokens) };
  }
  return { kind, tokens };
}

export function renderMarkdown(source: string): { html: string; headings: Heading[] } {
  const headings: Heading[] = [];
  const used = new Map<string, number>();

  const renderer: RendererObject = {
    heading(this: { parser: { parseInline: (tokens: Token[]) => string } }, token: Tokens.Heading) {
      const text = this.parser.parseInline(token.tokens);
      const plain = decodeEntities(text.replace(/<[^>]+>/g, ""));
      const base = slugify(plain) || "section";
      const count = used.get(base) ?? 0;
      used.set(base, count + 1);
      const id = count === 0 ? base : `${base}-${count}`;
      headings.push({ depth: token.depth, text: plain, id });
      return `<h${token.depth} id="${id}">${text}</h${token.depth}>\n`;
    },
    code(token: Tokens.Code) {
      const language = (token.lang || "").trim().split(/\s+/)[0] || "text";
      const known = hljs.getLanguage(language);
      const body = known
        ? hljs.highlight(token.text, { language, ignoreIllegals: true }).value
        : escapeHtml(token.text);
      return `<div class="code-block" data-language="${escapeHtml(language)}"><pre><code class="hljs language-${escapeHtml(language)}">${body}</code></pre></div>\n`;
    },
    blockquote(this: { parser: { parse: (tokens: Token[]) => string } }, token: Tokens.Blockquote) {
      const callout = calloutPart(token);
      if (!callout) {
        return `<blockquote>\n${this.parser.parse(token.tokens)}</blockquote>\n`;
      }
      const label = CALLOUT_LABELS[callout.kind] ?? callout.kind;
      const inner = this.parser.parse(callout.tokens);
      return `<blockquote class="callout callout--${callout.kind.toLowerCase()}"><p class="callout__label">${escapeHtml(label)}</p>\n${inner}</blockquote>\n`;
    },
    link(this: { parser: { parseInline: (tokens: Token[]) => string } }, token: Tokens.Link) {
      const text = this.parser.parseInline(token.tokens);
      const href = token.href ?? "";
      const external = /^https?:\/\//i.test(href);
      const title = token.title ? ` title="${escapeHtml(token.title)}"` : "";
      return `<a href="${escapeHtml(href)}"${title}${external ? ' target="_blank" rel="noreferrer noopener"' : ""}>${text}</a>`;
    },
  };

  const marked = new Marked({ gfm: true, breaks: false, renderer });
  const html = marked.parse(source, { async: false }) as string;
  return { html, headings };
}
