import { Title } from "@solidjs/meta";
import { For, Show, createEffect, createMemo } from "solid-js";
import { useLocation } from "@solidjs/router";
import { normalizeUrl, pageByUrl } from "../docs";
import { Badge } from "~/components/ui/badge";
import { buttonVariants } from "~/components/ui/button";
import { Separator } from "~/components/ui/separator";
import { cn } from "~/lib/utils";
import NotFound from "./NotFound";

export default function DocsArticle(props: { slug?: string }) {
  const location = useLocation();
  const page = createMemo(() => {
    if (props.slug !== undefined) {
      return pageByUrl(normalizeUrl(`/docs/${props.slug}`));
    }
    return pageByUrl(normalizeUrl(location.pathname));
  });
  let article: HTMLElement | undefined;

  const enhance = () => {
    if (typeof window === "undefined" || !article) return;
    for (const block of article.querySelectorAll<HTMLElement>(".code-block")) {
      if (block.querySelector(".code-copy")) continue;
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.slot = "button";
      button.className = cn(buttonVariants({ variant: "ghost", size: "xs" }), "code-copy");
      button.textContent = "Copy";
      button.addEventListener("click", async () => {
        const text = block.querySelector("code")?.textContent ?? "";
        try {
          await navigator.clipboard.writeText(text);
          button.textContent = "Copied";
          window.setTimeout(() => {
            button.textContent = "Copy";
          }, 1200);
        } catch {
          button.textContent = "Select";
        }
      });
      block.append(button);
    }
  };

  createEffect(
    () => page()?.html,
    () => {
      if (typeof window !== "undefined") window.setTimeout(enhance, 0);
    },
  );

  const toc = () => page()?.headings.filter((heading) => heading.depth <= 3) ?? [];

  return (
    <Show
      when={page()}
      fallback={
        <>
          <Title>Page not found — sql-builder</Title>
          <NotFound />
        </>
      }
    >
      {(doc) => (
        <>
          <Title>{`${doc().title} — sql-builder`}</Title>
          <div class="mx-auto flex w-full max-w-7xl flex-1 gap-8 px-4 py-8 sm:px-6 lg:gap-12 lg:px-8 lg:py-10">
            <article class="min-w-0 flex-1">
              <header class="mb-8 max-w-[780px] border-b border-border pb-6">
                <h1 class="text-[clamp(2rem,4vw,2.55rem)] font-semibold leading-[1.1] tracking-[-0.038em]">
                  {doc().title}
                </h1>
                <p class="mt-3 text-base leading-relaxed text-muted-foreground">{doc().summary}</p>
                <div class="mt-4 flex flex-wrap items-center gap-2">
                  <Badge variant="secondary" class="font-mono text-[10px] uppercase">
                    {doc().stability}
                  </Badge>
                  <Badge variant="outline" class="text-[11px] font-normal">
                    For {doc().audience}
                  </Badge>
                  <a
                    class={cn(buttonVariants({ variant: "outline", size: "xs" }), "font-mono text-[10px]")}
                    href={`${doc().url}index.md`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Markdown
                  </a>
                </div>
                <Show when={doc().prerequisites.length > 0}>
                  <p class="mt-3 text-xs text-muted-foreground">
                    Before this page: {doc().prerequisites.join(", ")}
                  </p>
                </Show>
              </header>

              <div
                class="doc-prose"
                ref={(element) => {
                  article = element;
                  if (typeof window !== "undefined") window.setTimeout(enhance, 0);
                }}
                innerHTML={doc().html}
              />

              <Show when={doc().related.length > 0}>
                <footer class="mt-10 max-w-[780px] border-t border-border pt-5">
                  <p class="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                    Related
                  </p>
                  <ul class="mt-2 flex flex-wrap gap-4 text-sm">
                    <For each={doc().related}>
                      {(link) => (
                        <li>
                          <a
                            class="text-primary underline underline-offset-4 hover:text-primary/80"
                            href={link.url}
                          >
                            {link.title}
                          </a>
                        </li>
                      )}
                    </For>
                  </ul>
                </footer>
              </Show>
            </article>

            <aside class="sticky top-20 hidden h-[calc(100svh-6rem)] w-56 shrink-0 flex-col overflow-y-auto xl:flex">
              <Show when={toc().length > 2}>
                <p class="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  On this page
                </p>
                <nav aria-label="On this page">
                  <ul class="border-l border-border">
                    <For each={toc()}>
                      {(item) => (
                        <li>
                          <a
                            class={cn(
                              "block py-1 text-xs leading-snug text-muted-foreground transition-colors hover:text-foreground",
                              item.depth === 3 ? "pl-6" : "pl-3",
                            )}
                            href={`#${item.id}`}
                          >
                            {item.text}
                          </a>
                        </li>
                      )}
                    </For>
                  </ul>
                </nav>
                <Separator class="my-4" />
              </Show>
              <div class="grid gap-1.5">
                <a
                  class={cn(buttonVariants({ variant: "outline", size: "sm" }), "justify-start text-xs")}
                  href={`https://github.com/gntrees/sql-builder/blob/main/site/${doc().source}`}
                  target="_blank"
                  rel="noopener"
                >
                  Edit this page
                </a>
                <a
                  class={cn(buttonVariants({ variant: "ghost", size: "sm" }), "justify-start text-xs")}
                  href={`https://vscode.dev/github/gntrees/sql-builder/blob/main/site/${doc().source}`}
                  target="_blank"
                  rel="noopener"
                  title="Open this file in VS Code for the Web"
                >
                  Open in VS Code Web
                </a>
              </div>
            </aside>
          </div>
        </>
      )}
    </Show>
  );
}
