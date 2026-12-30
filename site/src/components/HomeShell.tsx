import type { ParentProps } from "solid-js";
import { Show } from "solid-js";
import { useLocation } from "@solidjs/router";
import Logo from "./Logo";
import ThemeToggle from "./ThemeToggle";
import { buttonVariants } from "~/components/ui/button";
import { cn } from "~/lib/utils";

export default function HomeShell(
  props: ParentProps<{ theme: "light" | "dark"; onToggle: () => void }>,
) {
  const location = useLocation();
  const path = () => location.pathname.replace(/\.html$/, "").replace(/\/+$/, "") || "/";
  const isHome = () => path() === "/";

  return (
    <div class="flex min-h-svh flex-col bg-background">
      <header class="sticky top-0 z-40 border-b bg-background/85 backdrop-blur">
        <div class="mx-auto flex h-14 w-full max-w-6xl items-center gap-3 px-4 sm:px-6 lg:px-8">
          <a
            href="/"
            class="flex shrink-0 items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <Logo class="size-7 text-foreground" />
            <span class="text-sm font-semibold tracking-tight">sql-builder</span>
          </a>
          <nav class="ml-2 hidden items-center gap-1 sm:flex" aria-label="Main">
            <a
              class={cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-muted-foreground")}
              href="/docs/what-is-sql-builder/"
            >
              Docs
            </a>
            <Show when={!isHome()}>
              <a
                class={cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-muted-foreground")}
                href="/playground/"
              >
                Playground
              </a>
            </Show>
          </nav>
          <div class="ml-auto flex items-center gap-1">
            <a
              class={cn(
                buttonVariants({ variant: "ghost", size: "sm" }),
                "hidden text-muted-foreground md:inline-flex",
              )}
              href="https://github.com/gntrees/sql-builder"
              target="_blank"
              rel="noopener"
            >
              GitHub
            </a>
            <ThemeToggle theme={props.theme} onToggle={props.onToggle} />
            <a
              class={cn(buttonVariants({ size: "sm" }), "ml-1 hidden px-3 sm:inline-flex")}
              href="/docs/getting-started/"
            >
              Get started
            </a>
          </div>
        </div>
      </header>

      <main class="flex flex-1 flex-col">{props.children}</main>

      <footer class="border-t bg-background">
        <div class="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-xs text-muted-foreground sm:px-6 lg:px-8">
          <div class="flex items-center gap-2">
            <Logo class="size-4 text-foreground" />
            <span>sql-builder · one source, three targets</span>
          </div>
          <nav class="flex flex-wrap items-center gap-4" aria-label="Footer">
            <a class="transition-colors hover:text-foreground" href="/docs/what-is-sql-builder/">
              Docs
            </a>
            <Show when={!isHome()}>
              <a class="transition-colors hover:text-foreground" href="/playground/">
                Playground
              </a>
            </Show>
            <a class="transition-colors hover:text-foreground" href="/llms.txt" target="_blank" rel="noreferrer">
              llms.txt
            </a>
            <a
              class="transition-colors hover:text-foreground"
              href="/docs/what-is-sql-builder/index.md"
              target="_blank"
              rel="noreferrer"
            >
              Markdown
            </a>
            <a
              class="transition-colors hover:text-foreground"
              href="https://github.com/gntrees/sql-builder/blob/main/LICENSE"
              target="_blank"
              rel="noopener"
            >
              MIT
            </a>
            <a
              class="transition-colors hover:text-foreground"
              href="https://github.com/gntrees/sql-builder"
              target="_blank"
              rel="noopener"
            >
              Source
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
