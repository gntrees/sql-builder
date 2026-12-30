import { Title } from "@solidjs/meta";
import { createSignal } from "solid-js";
import PipelineGraph from "~/components/pipeline-graph";
import Logo from "~/components/Logo";
import { buttonVariants } from "~/components/ui/button";
import { cn } from "~/lib/utils";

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
    <button
      class={cn(buttonVariants({ size: "lg" }), "px-4")}
      type="button"
      aria-live="polite"
      onClick={copyPrompt}
    >
      {copied() ? "Copied" : "Copy agent prompt"}
    </button>
  );
}

export default function Home() {
  return (
    <div class="flex-1">
      <Title>sql-builder — typed tables and one query builder for TS, Python, Go</Title>

      <section class="relative flex min-h-[calc(100svh-3.5rem)] flex-col overflow-hidden">
        <div class="home-grid pointer-events-none absolute inset-0" aria-hidden="true" />
        <div class="relative mx-auto grid w-full max-w-6xl flex-1 items-center gap-8 px-4 pb-10 pt-16 sm:px-6 sm:pt-20 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:px-8 lg:pt-24">
          <div class="hero-rise">
            <div class="mb-5 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
              <Logo class="size-4 text-brand" />
              Lingua Tungga · three targets
            </div>
            <h1 class="max-w-3xl text-[2.5rem] font-semibold leading-[1.04] tracking-[-0.04em] sm:text-6xl lg:text-7xl">
              One SQL builder for three languages.
            </h1>
            <p class="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:mt-6 sm:text-lg">
              Written in Lingua Tungga and emitted as TypeScript, Python, and Go APIs. Build for
              Postgres, MySQL, or SQLite; your application’s driver executes the SQL.
            </p>
            <div class="mt-7 flex flex-wrap items-center gap-3 sm:mt-8">
              <CopyPrompt />
              <a
                class={cn(buttonVariants({ variant: "outline", size: "lg" }), "border-foreground/15 px-4")}
                href="/docs/what-is-sql-builder/"
              >
                Read the docs
              </a>
            </div>
          </div>

          <div class="hero-rise hero-rise-1 hidden h-[min(46vh,24rem)] items-center justify-center lg:flex" aria-hidden="true">
            <Logo class="h-72 w-40 text-brand/80" />
          </div>
        </div>
      </section>

      <section id="graph" class="scroll-mt-14 border-y bg-muted/25">
        <div class="mx-auto w-full max-w-[100rem] px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
          <div class="mb-8 grid items-end gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
            <h2 class="max-w-[13ch] text-2xl font-semibold tracking-tight sm:text-3xl lg:text-4xl">
              From schema to SQL
            </h2>
            <p class="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              A query in Lingua Tungga and the SQL it renders. Choose a language and database to see
              the target API and bound parameters.
            </p>
          </div>
          <PipelineGraph />
        </div>
      </section>

      <section id="why" class="scroll-mt-14 bg-background">
        <div class="mx-auto grid w-full max-w-6xl gap-8 px-4 py-20 sm:px-6 sm:py-28 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-24 lg:px-8 lg:py-36">
          <div>
            <p class="mb-4 font-mono text-xs text-muted-foreground">When a service changes shape</p>
            <h2 class="max-w-[11ch] text-[clamp(2.4rem,5vw,4.5rem)] font-semibold leading-[1.02] tracking-[-0.045em] text-balance">
              Porting an app is enough work.
            </h2>
          </div>
          <div class="max-w-2xl pt-2 lg:pt-9">
            <p class="text-[clamp(1.05rem,1.4vw,1.2rem)] leading-relaxed text-muted-foreground">
              Rebuilding a service in another language already means translating its logic. Split
              the backend into TypeScript, Python, and Go microservices, and someone has to keep
              query details aligned in all three.
            </p>
            <p class="mt-5 text-[clamp(1.05rem,1.4vw,1.2rem)] leading-relaxed text-muted-foreground">
              sql-builder keeps its semantics in one Lingua Tungga source and emits APIs for
              TypeScript, Python, and Go. Each can render dialect-specific SQL and bound parameters
              for Postgres, MySQL, or SQLite. Your app still brings the driver; the builder has
              declined that promotion.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
