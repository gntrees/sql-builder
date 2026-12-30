import { Link, Meta } from "@solidjs/meta";
import { Show, createEffect, createSignal, onSettled } from "solid-js";
import { useLocation } from "@solidjs/router";
import { Router } from "./router";
import { normalizeUrl, pageByUrl } from "./docs";
import DocsShell from "./components/DocsShell";
import HomeShell from "./components/HomeShell";
import "./styles.css";

const THEME_KEY = "sql-builder-theme";

function initialTheme(): "light" | "dark" {
  if (typeof window === "undefined") return "light";
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    /* ignore */
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyTheme(theme: "light" | "dark") {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("dark", theme === "dark");
  document.documentElement.dataset.theme = theme;
}

export default function App() {
  return (
    <Router>
      {(props) => {
        const [theme, setTheme] = createSignal<"light" | "dark">(initialTheme());
        const location = useLocation();
        const path = () => location.pathname.replace(/\.html$/, "").replace(/\/+$/, "") || "/";
        const page = () => pageByUrl(normalizeUrl(location.pathname));
        const isDocs = () => path() === "/docs" || path().startsWith("/docs/");
        const toggleTheme = () => setTheme(theme() === "dark" ? "light" : "dark");

        onSettled(() => applyTheme(theme()));
        createEffect(
          () => theme(),
          (value) => {
            applyTheme(value);
            try {
              localStorage.setItem(THEME_KEY, value);
            } catch {
              /* ignore */
            }
          },
        );

        return (
          <>
            <Meta
              name="description"
              content={
                page()?.summary ??
                "A SQL builder and Prisma schema codegen written in Lingua Tungga and emitted as TypeScript, Python, and Go APIs for Postgres, MySQL, and SQLite."
              }
            />
            <Link rel="canonical" href={`https://sql-builder.gntrees.com${location.pathname}`} />
            <Show
              when={isDocs()}
              fallback={
                <HomeShell theme={theme()} onToggle={toggleTheme}>
                  {props.children}
                </HomeShell>
              }
            >
              <DocsShell theme={theme()} onToggle={toggleTheme}>
                {props.children}
              </DocsShell>
            </Show>
          </>
        );
      }}
    </Router>
  );
}
