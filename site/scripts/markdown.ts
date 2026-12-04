import MarkdownIt, {
  type Env,
  type MarkdownIt as MarkdownItInstance,
  type MarkdownItOptions,
  type Renderer,
  type StateCore,
  type Token,
} from "markdown-it";
import githubDarkHighContrast from "@shikijs/themes/github-dark-high-contrast";
import githubLightHighContrast from "@shikijs/themes/github-light-high-contrast";
import { createHighlighter, type Highlighter } from "shiki";

export type Heading = {
  depth: number;
  text: string;
  id: string;
};

const LANGS = [
  "ts",
  "tsx",
  "js",
  "jsx",
  "json",
  "sql",
  "bash",
  "sh",
  "python",
  "go",
  "rust",
  "toml",
  "text",
  "diff",
];

let highlighter: Highlighter | undefined;

export async function prepareHighlighter(): Promise<void> {
  if (highlighter) return;
  highlighter = await createHighlighter({
    themes: [githubLightHighContrast, githubDarkHighContrast],
    langs: LANGS,
  });
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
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

function calloutRule(md: MarkdownItInstance): void {
  md.core.ruler.push("callouts", (state: StateCore) => {
    const tokens = state.tokens;
    for (let index = 0; index < tokens.length; index += 1) {
      const open = tokens[index];
      if (open?.type !== "blockquote_open") continue;

      const paragraph = tokens[index + 1];
      const inline = tokens[index + 2];
      if (paragraph?.type !== "paragraph_open" || inline?.type !== "inline") continue;

      const match = /^\[!([A-Z]+)\]\s*/.exec(inline.content);
      if (!match) continue;

      const kind = match[1] ?? "";
      const label = CALLOUT_LABELS[kind];
      if (!label) continue;

      inline.content = inline.content.slice(match[0].length);
      const children = inline.children;
      if (children?.[0]?.type === "text") {
        children[0].content = children[0].content.replace(/^\[![A-Z]+\]\s*/, "");
      }

      open.attrJoin("class", `callout callout--${kind.toLowerCase()}`);
      open.meta = { ...open.meta, calloutLabel: label };
    }
  });

  md.renderer.rules.blockquote_open = (
    tokens: Token[],
    index: number,
    options: Required<MarkdownItOptions>,
    env: Env | undefined,
    self: Renderer,
  ) => {
    const token = tokens[index];
    if (!token) return self.renderToken(tokens, index, options);
    const label = (token.meta as { calloutLabel?: string } | undefined)?.calloutLabel;
    const rendered = self.renderToken(tokens, index, options);
    if (!label) return rendered;
    return `${rendered}<p class="callout__label">${escapeHtml(label)}</p>`;
  };
}

function headingRule(md: MarkdownItInstance, headings: Heading[]): void {
  const seen = new Map<string, number>();
  md.core.ruler.push("heading-ids", (state: StateCore) => {
    const tokens = state.tokens;
    for (let index = 0; index < tokens.length; index += 1) {
      const token = tokens[index];
      if (token?.type !== "heading_open") continue;
      const inline = tokens[index + 1];
      const text = (inline?.content ?? "").trim();
      const base = slugify(text) || "section";
      const count = seen.get(base) ?? 0;
      seen.set(base, count + 1);
      const id = count === 0 ? base : `${base}-${count}`;
      token.attrSet("id", id);
      headings.push({ depth: Number(token.tag.slice(1)), text, id });
    }
  });
}

function linkRule(md: MarkdownItInstance): void {
  const base = md.renderer.rules.link_open;
  md.renderer.rules.link_open = (
    tokens: Token[],
    index: number,
    options: Required<MarkdownItOptions>,
    env: Env | undefined,
    self: Renderer,
  ) => {
    const token = tokens[index];
    const href = String(token?.attrGet("href") ?? "");
    if (token && /^https?:\/\//.test(href)) {
      token.attrSet("target", "_blank");
      token.attrSet("rel", "noreferrer noopener");
    }
    if (base) return base(tokens, index, options, env, self);
    return self.renderToken(tokens, index, options);
  };
}

export function renderMarkdown(source: string): { html: string; headings: Heading[] } {
  const md = new MarkdownIt({ html: false, linkify: false, typographer: false });
  const headings: Heading[] = [];

  headingRule(md, headings);
  calloutRule(md);
  linkRule(md);

  md.options.highlight = (code, language) => {
    const requested = language.trim().toLowerCase();
    const resolved = requested === "lt" ? "ts" : requested;
    const lang = highlighter?.getLoadedLanguages().includes(resolved) ? resolved : "text";
    if (!highlighter) return `<pre class="code code--plain"><code>${escapeHtml(code)}</code></pre>`;
    const html = highlighter.codeToHtml(code, {
      lang,
      themes: { light: "github-light-high-contrast", dark: "github-dark-high-contrast" },
      defaultColor: false,
    });
    const label = language.trim() || "text";
    return `<div class="code" data-lang="${escapeHtml(label)}">${html}</div>`;
  };

  const html = md.render(source);
  return { html, headings };
}
