import { Show, createSignal } from "solid-js";
import Demo from "~/demo/demo";

const PROMPT = `Set up @gntrees/sql-builder in this repository.

1. Read https://sql-builder.gntrees.com/llms.txt for the map of the docs.
2. Add @gntrees/sql-builder and run the codegen so the TypeScript package is emitted.
3. Use the generated tables in place of hand-written ones: db.select().from(users).where(users.id.eq(1)).
4. Run the verify command and keep the SQL and bound parameters unchanged.

Ask me before editing the Prisma schema.`;

function CopyPrompt(props: { label?: string }) {
  const [copied, setCopied] = createSignal(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(PROMPT);
    } catch {
      const area = document.createElement("textarea");
      area.value = PROMPT;
      document.body.append(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <button class="btn" type="button" onClick={copy}>
      <Show when={copied()} fallback={props.label ?? "Copy agent prompt"}>
        Copied to clipboard
      </Show>
    </button>
  );
}

export default function Home() {
  return (
    <>
      <section class="hero" data-enter>
        <div class="wrap hero__grid">
          <div class="hero__text">
            <p class="kicker">Agent-first · drizzle-like</p>
            <h1>Write the schema and the query once</h1>
            <p class="lead">
              sql-builder reads your Prisma schema, generates typed tables, and emits the same
              query builder for TypeScript, Python, and Go. Every target renders identical SQL and
              parameters.
            </p>
            <div class="actions">
              <CopyPrompt />
              <a class="btn btn--ghost" href="/docs/what-is-sql-builder/">
                Read the docs
              </a>
            </div>
            <p class="proof-line">docs written for agents · markdown twins · llms.txt</p>
          </div>

          <div class="hero__art flow" data-visual="pipeline">
            <div class="flow__node">
              <span>01</span>
              <strong>schema.prisma</strong>
              <em>your tables</em>
            </div>
            <span class="flow__arrow" aria-hidden="true" />
            <div class="flow__node">
              <span>02</span>
              <strong>schema.json</strong>
              <em>one IR</em>
            </div>
            <span class="flow__arrow" aria-hidden="true" />
            <div class="flow__node">
              <span>03</span>
              <strong>.lt source</strong>
              <em>one builder</em>
            </div>
            <span class="flow__arrow" aria-hidden="true" />
            <div class="flow__node flow__node--out">
              <span>04</span>
              <strong>TS · Py · Go</strong>
              <em>same SQL</em>
            </div>
          </div>
        </div>
      </section>

      <section class="section section--screen" id="how">
        <div class="wrap">
          <div class="section__head">
            <h2>How it works</h2>
            <p>
              Four steps, no wrapper around another ORM. The builder is ported, so each language
              speaks its own conventions and returns the same bytes.
            </p>
          </div>
          <ol class="steps">
            <li>
              <span class="steps__n">1</span>
              <h3>Point it at your schema</h3>
              <p>Prisma introspection produces a versioned schema.json: columns, defaults, indexes, enums, foreign keys.</p>
            </li>
            <li>
              <span class="steps__n">2</span>
              <h3>Generate typed tables</h3>
              <p>Each table becomes a module with typed columns, so editors and agents see every field.</p>
            </li>
            <li>
              <span class="steps__n">3</span>
              <h3>Query in your language</h3>
              <p>One builder, emitted for TypeScript, Python, and Go — camelCase, snake_case, PascalCase.</p>
            </li>
            <li>
              <span class="steps__n">4</span>
              <h3>Get SQL and params</h3>
              <p>Values stay bound, identifiers follow the dialect, and the result is checked against the reference output.</p>
            </li>
          </ol>
        </div>
      </section>

      <section class="section section--screen" id="use">
        <div class="wrap">
          <div class="use">
            <div class="use__text">
              <p class="eyebrow">Use it from your agent</p>
              <h2>Paste one prompt</h2>
              <p>
                The site ships its own instructions: <code>llms.txt</code>, markdown twins, and a
                verified reference. Your agent reads them, installs the package, and keeps the SQL
                stable.
              </p>
              <CopyPrompt label="Copy the prompt" />
            </div>
            <pre class="prompt"><code>{PROMPT}</code></pre>
          </div>
        </div>
      </section>

      <section class="section section--demo" id="demo">
        <div class="wrap">
          <div class="section__head">
            <h2>See it run</h2>
            <p>
              Build a query here. The left pane is this repository's builder, the right pane is the
              reference implementation it is checked against.
            </p>
          </div>
          <Demo />
        </div>
      </section>

      <section class="close" id="start">
        <div class="wrap">
          <h2>Start with the prompt, keep the docs for your agent</h2>
          <p>
            Humans can stop here. The rest of the site is written to be read by an agent: one
            markdown source, one page per concept, no hand-waving.
          </p>
          <div class="actions">
            <CopyPrompt />
            <a class="btn btn--ghost" href="/docs/what-is-sql-builder/">
              Open the docs
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
