import { createSignal } from "solid-js";
import PipelineGraph from "~/components/pipeline-graph";

const AGENT_PROMPT =
  "Read https://sql-builder.gntrees.com/llms.txt and use it to integrate @gntrees/sql-builder in this repository.";

function CopyPrompt() {
  const [copied, setCopied] = createSignal(false);

  function fallbackCopy() {
    const input = document.createElement("textarea");
    input.value = AGENT_PROMPT;
    input.style.position = "fixed";
    input.style.opacity = "0";
    document.body.append(input);
    input.select();
    const succeeded = document.execCommand("copy");
    input.remove();
    return succeeded;
  }

  function copyPrompt() {
    const copiedWithFallback = fallbackCopy();
    setCopied(true);
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(AGENT_PROMPT).catch(() => {
        setCopied(copiedWithFallback);
      });
    } else if (!copiedWithFallback) {
      setCopied(false);
    }
    window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <button class="btn" type="button" aria-live="polite" onClick={copyPrompt}>
      {copied() ? "Copied" : "Copy agent prompt"}
    </button>
  );
}

export default function Home() {
  return (
    <>
      <section class="hero" data-enter>
        <div class="wrap hero__grid">
          <div class="hero__text">
            <h1>One SQL builder for three languages.</h1>
            <p class="lead">
              Written in Lingua Tungga and emitted as TypeScript, Python, and Go APIs. Build for
              Postgres, MySQL, or SQLite; your application’s driver executes the SQL.
            </p>
            <div class="actions">
              <CopyPrompt />
              <a class="btn btn--ghost" href="/docs/what-is-sql-builder/">
                Read the docs
              </a>
            </div>
          </div>

          <div class="hero__tree" aria-hidden="true">
            <span class="tree-mark" />
          </div>
        </div>
      </section>

      <section class="section section--screen section--graph" id="graph">
        <div class="wrap">
          <div class="section__head">
            <h2>From schema to SQL</h2>
            <p>
              A query in Lingua Tungga and the SQL it renders. Choose a language and database to see
              the target API and bound parameters.
            </p>
          </div>
          <PipelineGraph />
        </div>
      </section>

      <section class="section story-section" id="why">
        <div class="wrap story">
          <div class="story__lead">
            <p class="eyebrow">When a service changes shape</p>
            <h2>Porting an app is enough work.</h2>
          </div>
          <div class="story__body">
            <p>
              Rebuilding a service in another language already means translating its logic. Split
              the backend into TypeScript, Python, and Go microservices, and someone has to keep
              query details aligned in all three.
            </p>
            <p>
              sql-builder keeps its semantics in one Lingua Tungga source and emits APIs for
              TypeScript, Python, and Go. Each can render dialect-specific SQL and bound parameters
              for Postgres, MySQL, or SQLite. Your app still brings the driver; the builder has
              declined that promotion.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
