import { useLocation } from "@solidjs/router";
import { useHead } from "@solidjs/web";
import { Toggle } from "@ui-sdk/solid/toggle";
import { For, Show, createSignal, onCleanup, onSettled } from "solid-js";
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
  "/": "One SQL builder for three languages — sql-builder",
  "/playground/": "Playground — sql-builder",
};

function Sidebar() {
  let sidebar!: HTMLDetailsElement;

  onSettled(() => {
    const query = window.matchMedia("(max-width: 68rem)");
    const sync = () => {
      sidebar.open = !query.matches;
    };
    sync();
    query.addEventListener("change", sync);
    onCleanup(() => query.removeEventListener("change", sync));
  });

  return (
    <details class="sidebar" ref={sidebar} open>
      <summary class="sidebar__summary">Documentation</summary>
      <nav aria-label="Documentation">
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
    </details>
  );
}

export function Shell(props: { children: JSX.Element }) {
  const location = useLocation();
  const page = () => pageByUrl(normalizeUrl(location.pathname));
  const isDocs = () => normalizeUrl(location.pathname).startsWith("/docs/");
  const isHome = () => normalizeUrl(location.pathname) === "/";
  const [menuOpen, setMenuOpen] = createSignal(false);

  useHead(() => {
    const current = page();
    const fixed = FIXED_TITLES[normalizeUrl(location.pathname)];
    const title = fixed ?? (current ? `${current.title} — sql-builder` : "sql-builder — typed tables and one query builder for TS, Python, Go");
    const description = current
      ? current.summary
      : "A SQL builder and Prisma schema codegen written in Lingua Tungga and emitted as TypeScript, Python, and Go APIs for Postgres, MySQL, and SQLite.";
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
          <span class="wordmark__mark" aria-hidden="true" />
          sql-builder
        </a>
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
          <Show when={!isHome()}>
            <a class="masthead__link" href="/playground/">
              Playground
            </a>
          </Show>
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
        <p class="colophon__brand">
          <span class="wordmark__mark" aria-hidden="true" />
          <span>MIT licensed. Generated pages stay in sync with the repository.</span>
        </p>
        <p class="colophon__meta">
          <a href="/docs/what-is-sql-builder/">Docs</a>
          <span aria-hidden="true">·</span>
          <Show when={!isHome()}>
            <a href="/playground/">Playground</a>
            <span aria-hidden="true">·</span>
          </Show>
          <a href="/llms.txt" target="_blank" rel="noreferrer">llms.txt</a>
          <span aria-hidden="true">·</span>
          <a href="/docs/what-is-sql-builder/index.md" target="_blank" rel="noreferrer">Markdown</a>
          <span aria-hidden="true">·</span>
          <a href="https://github.com/gntrees/sql-builder">GitHub</a>
        </p>
      </footer>
    </div>
  );
}
