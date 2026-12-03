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
              It reads your Prisma schema, generates typed tables, and emits one query builder for
              TypeScript, Python, and Go. It renders SQL and bound parameters; your driver runs
              them.
            </p>
            <div class="actions">
              <CopyPrompt />
              <a class="btn btn--ghost" href="/docs/what-is-sql-builder/">
                Read the docs
              </a>
            </div>
            <p class="proof-line">bun add @gntrees/sql-builder · docs in llms.txt · MIT</p>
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
              The builder is ported, not wrapped. Each language keeps its own conventions, and all
              three return the same bytes for the same query.
            </p>
          </div>
          <div class="graph" data-visual="pipeline">
            <div class="graph__stage">
              <div class="graph__node">
                <span>input</span>
                <strong>schema.prisma</strong>
                <em>tables you already have</em>
              </div>
              <span class="graph__edge" aria-hidden="true" />
              <div class="graph__node">
                <span>step 1</span>
                <strong>schema.json</strong>
                <em>versioned IR, v3</em>
              </div>
              <span class="graph__edge" aria-hidden="true" />
              <div class="graph__node graph__node--accent">
                <span>step 2</span>
                <strong>builder.lt</strong>
                <em>written once, in Lingua Tungga</em>
              </div>
            </div>

            <div class="graph__fan" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>

            <div class="graph__lanes">
              <div class="graph__lane">
                <strong>TypeScript</strong>
                <code>db.select().from(users).where(users.id.eq(1))</code>
              </div>
              <div class="graph__lane">
                <strong>Python</strong>
                <code>db.select().from_(users).where(users.id.eq(1))</code>
              </div>
              <div class="graph__lane">
                <strong>Go</strong>
                <code>db.Select().From(users).Where(users.Id.Eq(1))</code>
              </div>
            </div>

            <div class="graph__fan graph__fan--merge" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>

            <div class="graph__out">
              <span class="graph__node-label">same bytes out</span>
              <code>select "id" from "users" where "users"."id" = $1</code>
              <span class="graph__params">params [1] · postgres, mysql, sqlite</span>
            </div>
          </div>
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

      <section class="section section--screen" id="verified">
        <div class="wrap">
          <div class="section__head">
            <h2>What gets checked</h2>
            <p>
              41 cases, each rendered for three targets and three dialects, then compared with the
              reference output: 369 comparisons. A single byte of drift fails the build.
            </p>
          </div>
          <div class="matrix">
            <div class="matrix__cell"><span>schema</span><strong>8</strong><i style="--w:100%" /></div>
            <div class="matrix__cell"><span>dml</span><strong>6</strong><i style="--w:75%" /></div>
            <div class="matrix__cell"><span>operators</span><strong>6</strong><i style="--w:75%" /></div>
            <div class="matrix__cell"><span>select</span><strong>6</strong><i style="--w:75%" /></div>
            <div class="matrix__cell"><span>joins</span><strong>5</strong><i style="--w:62%" /></div>
            <div class="matrix__cell"><span>set ops</span><strong>3</strong><i style="--w:38%" /></div>
            <div class="matrix__cell"><span>sql</span><strong>3</strong><i style="--w:38%" /></div>
            <div class="matrix__cell"><span>subquery</span><strong>3</strong><i style="--w:38%" /></div>
            <div class="matrix__cell"><span>cte</span><strong>1</strong><i style="--w:13%" /></div>
          </div>
          <p class="limits">
            It renders SQL and parameters, not rows: bring your own driver. No migrations. Pre-1.0.
            Prisma features the IR cannot represent are recorded in <code>unsupported.json</code>,
            never dropped silently.
          </p>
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
