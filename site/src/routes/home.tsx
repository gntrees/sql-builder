import { For, createSignal } from "solid-js";
import Demo from "~/demo/demo";

const FACTS = [
  { label: "Parity cases", value: "41" },
  { label: "Target languages", value: "3" },
  { label: "SQL dialects", value: "3" },
  { label: "Allowed drift", value: "0" },
];

const RUNS = [
  { name: "select/where", state: "pass" },
  { name: "joins/inner", state: "pass" },
  { name: "cte", state: "pass" },
  { name: "insert/returning", state: "pass" },
  { name: "operators/like", state: "pass" },
  { name: "relations/join", state: "pass" },
];

const CASES = [
  "cte",
  "select/where",
  "select/aggregate",
  "joins/inner",
  "operators/like",
  "insert/returning",
  "update/where",
  "delete/where",
  "relations/join",
  "schema/namespace",
];

function Marquee() {
  const [paused, setPaused] = createSignal(false);
  const row = () => [...CASES, ...CASES];

  return (
    <div class="marquee" data-paused={paused() ? "true" : "false"}>
      <div class="marquee__row" aria-hidden="true">
        <For each={row()}>{(name) => <span>{name}</span>}</For>
      </div>
      <button
        class="marquee__pause"
        type="button"
        aria-label={paused() ? "Resume the case list" : "Pause the case list"}
        onClick={() => setPaused((value) => !value)}
      >
        {paused() ? "▶" : "❚❚"}
      </button>
    </div>
  );
}

export default function Home() {
  return (
    <>
      <section class="hero" data-enter>
        <div class="wrap hero__grid">
          <div class="hero__text">
            <p class="kicker">Drizzle-compatible · Lingua Tungga</p>
            <h1>SQL builder with byte-for-byte parity</h1>
            <p class="lead">
              One source emits TypeScript, Python, and Go. Every query is compared with
              drizzle-orm 0.44.4 in this browser: SQL text and bound parameters, not a summary.
            </p>
            <div class="actions">
              <a class="btn" href="/docs/what-is-sql-builder/">
                Read the docs
              </a>
              <a class="btn btn--ghost" href="/playground/">
                See the cases
              </a>
            </div>
            <p class="proof-line">41 parity cases · 3 targets · 3 dialects · 0 differences</p>
          </div>

          <div class="hero__art" data-visual="query-window">
            <div class="window">
              <div class="window__bar">
                <span data-dot="" />
                <span data-dot="" />
                <span data-title="">select.ts</span>
              </div>
              <pre class="window__code">
                <code>
                  <span class="kw">db</span>.select()
                  {"\n"}
                  {"  "}.from(users)
                  {"\n"}
                  {"  "}.where(users.id.eq(<span class="str">1</span>))
                  {"\n"}
                  {"  "}.limit(<span class="str">10</span>);
                </code>
              </pre>
              <p class="window__params">
                postgres · <b>select "id", "name", "active", "age", "email", "role"</b>
              </p>
            </div>
            <p class="verdict-card">
              <strong>✓</strong> identical to drizzle-orm
            </p>
          </div>
        </div>
      </section>

      <section class="section section--screen" id="claim">
        <div class="wrap">
          <div class="section__head">
            <h2>The claim is the product</h2>
            <p>
              A port that cannot be compared is not a port. Every case runs on three targets and
              three dialects, and a single byte of drift fails the build.
            </p>
          </div>
          <div class="claim__grid">
            <dl class="stats">
              <For each={FACTS}>
                {(fact) => (
                  <div>
                    <dt>{fact.label}</dt>
                    <dd>{fact.value}</dd>
                  </div>
                )}
              </For>
            </dl>
            <div class="runlist" data-visual="parity-run">
              <p class="runlist__head">
                <span>parity run</span>
                <span>41 cases</span>
              </p>
              <For each={RUNS}>
                {(run) => (
                  <p class="runlist__row">
                    <span>{run.name}</span>
                    <span data-state={run.state}>pass</span>
                  </p>
                )}
              </For>
              <p class="runlist__foot">0 failures · typescript, python, go</p>
            </div>
          </div>
          <Marquee />
        </div>
      </section>

      <section class="section section--demo" id="demo">
        <div class="wrap">
          <div class="section__head">
            <h2>Run both builders</h2>
            <p>
              Change the query. The left pane is this repository's TypeScript port, the right pane
              is drizzle-orm 0.44.4. They should not differ by a character.
            </p>
          </div>
          <Demo />
        </div>
      </section>

      <section class="section section--screen" id="pipeline">
        <div class="wrap">
          <div class="section__head">
            <h2>From schema to SQL, once</h2>
            <p>
              Prisma DMMF becomes a versioned schema IR, the builder is written once in Lingua
              Tungga, and each target language is emitted from it.
            </p>
          </div>
          <div class="pipeline">
            <article class="lane">
              <p class="lane__index">01 / schema</p>
              <h3>Prisma DMMF in</h3>
              <p>Tables, columns, defaults, indexes, enums, and foreign keys become schema.json.</p>
              <pre>
                <code>{`{
  "model": "users",
  "columns": [
    { "name": "id", "type": "Int" },
    { "name": "name", "type": "Str" }
  ]
}`}</code>
              </pre>
            </article>
            <article class="lane">
              <p class="lane__index">02 / source</p>
              <h3>One builder</h3>
              <p>The query builder is written once, then rendered with each language's conventions.</p>
              <pre>
                <code>{`db.select()
  .from(users)
  .where(users.id.eq(1));`}</code>
              </pre>
            </article>
            <article class="lane">
              <p class="lane__index">03 / output</p>
              <h3>Same SQL, three dialects</h3>
              <p>Identifiers, placeholders, and parameters follow Drizzle exactly.</p>
              <pre>
                <code>{`select "id", "name"
from "users"
where "users"."id" = $1
-- params: [1]`}</code>
              </pre>
            </article>
          </div>
        </div>
      </section>

      <section class="close" id="start">
        <div class="wrap">
          <h2>Read the docs, then check the cases</h2>
          <p>
            The introduction explains the pipeline and what compatibility means here. The
            playground shows all 41 cases next to their recorded Drizzle output.
          </p>
          <div class="actions">
            <a class="btn" href="/docs/what-is-sql-builder/">
              Read the docs
            </a>
            <a class="btn btn--ghost" href="/playground/">
              Open the playground
            </a>
          </div>
          <div class="close__grid">
            <p class="close__cmd"><span>install</span><code>bun add @gntrees/sql-builder</code></p>
            <ul class="close__links">
              <li>
                <a href="/docs/what-is-sql-builder/">Introduction</a>
                <span>the pipeline and what parity means</span>
              </li>
              <li>
                <a href="/playground/">Parity gallery</a>
                <span>41 cases against recorded Drizzle output</span>
              </li>
              <li>
                <a href="https://github.com/gntrees/sql-builder">Source</a>
                <span>MIT licensed, gates included</span>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </>
  );
}
