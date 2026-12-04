import { For } from "solid-js";

type Language = "lt" | "prisma" | "sql" | "ts" | "py" | "go";
type TokenKind = "plain" | "keyword" | "string" | "number" | "comment" | "function" | "type" | "ident";

type Token = { kind: TokenKind; text: string };

const KEYWORDS: Record<Language, Set<string>> = {
  lt: new Set(["let", "fn", "export", "import", "package", "build", "true", "false"]),
  prisma: new Set(["model", "enum", "datasource", "generator"]),
  sql: new Set([
    "select",
    "from",
    "inner",
    "join",
    "on",
    "where",
    "order",
    "by",
    "asc",
    "desc",
    "limit",
    "offset",
    "group",
    "having",
    "left",
    "right",
    "outer",
    "and",
    "or",
    "not",
    "null",
    "as",
    "insert",
    "update",
    "delete",
    "values",
    "set",
    "returning",
  ]),
  ts: new Set(["const", "let", "function", "return", "true", "false", "null"]),
  py: new Set(["def", "return", "True", "False", "None", "and", "or", "not"]),
  go: new Set(["func", "package", "var", "return", "nil", "true", "false"]),
};

const TYPES: Record<Language, Set<string>> = {
  lt: new Set(["Int", "String", "Boolean", "IntColumn", "StrColumn", "BoolColumn", "UsersTable", "Table"]),
  prisma: new Set(["Int", "String", "Boolean", "DateTime"]),
  sql: new Set([]),
  ts: new Set(["string", "number", "boolean"]),
  py: new Set(["str", "int", "bool"]),
  go: new Set(["string", "int", "bool", "TableInfo"]),
};

const TOKEN =
  /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\/\/[^\n]*|#[^\n]*|--[^\n]*|\$\d+|\b\d+\b|[A-Za-z_][A-Za-z0-9_]*|\s+|./g;

function classify(text: string, rest: string, lang: Language): TokenKind {
  if (text.startsWith('"') || text.startsWith("'") || text.startsWith("`")) {
    if (lang === "sql" && !text.startsWith("'")) return "ident";
    return "string";
  }
  if (text.startsWith("//") || text.startsWith("#") || text.startsWith("--")) return "comment";
  if (/^\$?\d+$/.test(text)) return "number";
  if (/^[A-Za-z_]/.test(text)) {
    if (KEYWORDS[lang].has(text)) return "keyword";
    if (TYPES[lang].has(text)) return "type";
    if (/^\s*\(/.test(rest)) return "function";
  }
  return "plain";
}

function tokenize(code: string, lang: Language): Token[] {
  const tokens: Token[] = [];
  for (const match of code.matchAll(TOKEN)) {
    const text = match[0];
    const rest = code.slice((match.index ?? 0) + text.length);
    tokens.push({ kind: classify(text, rest, lang), text });
  }
  return tokens;
}

export function Highlight(props: { code: string; lang: Language }) {
  return (
    <code>
      <For each={tokenize(props.code, props.lang)}>
        {(token) =>
          token.kind === "plain" ? (
            token.text
          ) : (
            <span class={`tok-${token.kind}`}>{token.text}</span>
          )
        }
      </For>
    </code>
  );
}
