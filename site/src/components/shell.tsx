import { useLocation } from "@solidjs/router";
import { useHead } from "@solidjs/web";
import { Toggle } from "@ui-sdk/solid/toggle";
import { For, Show, createSignal, onSettled } from "solid-js";
import type { JSX } from "@solidjs/web";
import { normalizeUrl, pageByUrl, pages, sections } from "~/docs";

const THEME_KEY = "sql-builder-theme";
type Theme = "light" | "dark";

function readTheme(): Theme {
  const applied = document.documentElement.dataset["theme"];
  if (applied === "light" || applied === "dark") return applied;
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    // Storage can be unavailable; fall through to the system preference.
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyTheme(theme: Theme): void {
  document.documentElement.dataset["theme"] = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore storage failures; the in-memory theme still applies.
  }
}

function ThemeToggle() {
  const [theme, setTheme] = createSignal<Theme>("light");

  onSettled(() => {
    setTheme(readTheme());
  });

  return (
    <Toggle
      class="theme-toggle"
      pressed={theme() === "dark"}
      onPressedChange={(pressed) => {
        const next: Theme = pressed ? "dark" : "light";
        setTheme(next);
        applyTheme(next);
      }}
      aria-label={theme() === "dark" ? "Switch to light theme" : "Switch to dark theme"}
    >
      <span aria-hidden="true">{theme() === "dark" ? "☾" : "☀"}</span>
    </Toggle>
  );
}

const pagesByUrl = new Map(pages.map((page) => [page.url, page]));

const FIXED_TITLES: Record<string, string> = {
  "/playground/": "Playground — sql-builder",
};

function Sidebar() {
  return (
    <nav class="sidebar" aria-label="Documentation">
      <For each={sections}>
        {(section) => (
          <div class="sidebar__group">
            <p class="sidebar__label">{section.section}</p>
            <ul>
              <For each={section.urls}>
                {(url) => {
                  const page = pagesByUrl.get(url);
                  return (
                    <Show when={page}>
                      {(entry) => (
                        <li>
                          <a href={entry().url}>{entry().title}</a>
                        </li>
                      )}
                    </Show>
                  );
                }}
              </For>
            </ul>
          </div>
        )}
      </For>
    </nav>
  );
}

export function Shell(props: { children: JSX.Element }) {
  const location = useLocation();
  const page = () => pageByUrl(normalizeUrl(location.pathname));
  const isDocs = () => normalizeUrl(location.pathname).startsWith("/docs/");
  const [menuOpen, setMenuOpen] = createSignal(false);

  useHead(() => {
    const current = page();
    const fixed = FIXED_TITLES[normalizeUrl(location.pathname)];
    const title = fixed ?? (current ? `${current.title} — sql-builder` : "sql-builder — typed tables and one query builder for TS, Python, Go");
    const description = current
      ? current.summary
      : "Typed tables and one query builder for TypeScript, Python, and Go, generated from a Prisma schema.";
    return [
      { tag: "title", props: { children: title } },
      { tag: "meta", props: { name: "description", content: description } },
      { tag: "link", props: { rel: "canonical", href: `https://sql-builder.gntrees.com${location.pathname}` } },
    ];
  });

  return (
    <div class="page">
      <a class="skip-link" href="#main">
        Skip to content
      </a>

      <header class="masthead nav">
        <a class="wordmark" href="/">
          <span class="wordmark__mark" aria-hidden="true">
            ▚
          </span>
          sql-builder
        </a>
        <p class="masthead__note">Lingua Tungga → TypeScript, Python, Go</p>
        <button
          class="nav__toggle menu-toggle"
          type="button"
          aria-expanded={menuOpen() ? "true" : "false"}
          aria-controls="site-menu"
          onClick={() => setMenuOpen((value) => !value)}
        >
          <span aria-hidden="true">{menuOpen() ? "✕" : "☰"}</span>
          <span class="visually-hidden">Menu</span>
        </button>

        <div class="masthead__actions" id="site-menu" data-open={menuOpen() ? "true" : "false"}>
          <a class="masthead__link" href="/docs/what-is-sql-builder/">
            Docs
          </a>
          <a class="masthead__link" href="/playground/">
            Playground
          </a>
          <a class="masthead__link" href="https://github.com/gntrees/sql-builder">
            GitHub
          </a>
          <ThemeToggle />
        </div>
      </header>

      <div class="page__body" data-docs={isDocs() ? "true" : "false"}>
        <Show when={isDocs()}>
          <Sidebar />
        </Show>
        <main class="content" id="main">
          {props.children}
        </main>
      </div>

      <footer class="colophon">
        <p>MIT licensed. Generated pages stay in sync with the repository.</p>
        <p class="colophon__meta">
          <a href="/llms.txt">llms.txt</a>
          <span aria-hidden="true">·</span>
          <a href="/docs/what-is-sql-builder/index.md">Markdown</a>
          <span aria-hidden="true">·</span>
          <a href="https://github.com/gntrees/sql-builder">Source</a>
        </p>
      </footer>
    </div>
  );
}
