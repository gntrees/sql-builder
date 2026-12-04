import { useLocation } from "@solidjs/router";
import { For, Show } from "solid-js";
import { normalizeUrl, pageByUrl } from "~/docs";

export default function Doc() {
  const location = useLocation();
  const page = () => pageByUrl(normalizeUrl(location.pathname));

  return (
    <Show
      when={page()}
      fallback={
        <section class="missing">
          <h1>Page not found</h1>
          <p>There is no document at {location.pathname}.</p>
          <p>
            <a href="/docs/what-is-sql-builder/">Start with the introduction</a>
          </p>
        </section>
      }
    >
      {(doc) => (
        <article class="doc">
          <nav class="crumbs" aria-label="Breadcrumb">
            <a href="/">Home</a>
            <span aria-hidden="true">/</span>
            <span>{doc().section}</span>
          </nav>

          <header class="doc__header">
            <h1>{doc().title}</h1>
            <p class="doc__summary">{doc().summary}</p>
            <div class="doc__meta">
              <span class="tag" data-stability={doc().stability}>
                {doc().stability}
              </span>
              <span class="tag">For {doc().audience}</span>
              <a
                class="tag tag--link"
                href={`${doc().url}index.md`}
                target="_blank"
                rel="noreferrer"
              >
                Markdown
              </a>
            </div>
            <Show when={doc().prerequisites.length > 0}>
              <p class="doc__prereq">
                Before this page: {doc().prerequisites.join(", ")}
              </p>
            </Show>
          </header>

          <div class="doc__layout">
            <div class="prose" innerHTML={doc().html} />

            <Show when={doc().headings.filter((heading) => heading.depth <= 3).length > 2}>
              <aside class="toc" aria-label="On this page">
                <p class="toc__label">On this page</p>
                <ul>
                  <For each={doc().headings.filter((heading) => heading.depth <= 3)}>
                    {(heading) => (
                      <li data-depth={heading.depth}>
                        <a href={`#${heading.id}`}>{heading.text}</a>
                      </li>
                    )}
                  </For>
                </ul>
              </aside>
            </Show>
          </div>

          <Show when={doc().related.length > 0}>
            <footer class="doc__related">
              <p class="doc__related-label">Related</p>
              <ul>
                <For each={doc().related}>
                  {(link) => (
                    <li>
                      <a href={link.url}>{link.title}</a>
                    </li>
                  )}
                </For>
              </ul>
            </footer>
          </Show>
        </article>
      )}
    </Show>
  );
}
